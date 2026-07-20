use crate::error::AppResult;
use crate::search;
use crate::state::SharedState;
use notify::{RecursiveMode, Watcher};
use notify_debouncer_full::{new_debouncer, DebounceEventResult};
use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// Watch the vault root for markdown changes, incrementally reindexing touched
/// files and emitting `vault-changed` so the UI can refresh its tree.
///
/// Returns the debouncer boxed as `Any`; keeping it alive keeps watching, and
/// dropping it stops. Ownership lives in [`crate::state::VaultState`].
pub fn start(app: AppHandle, root: PathBuf) -> AppResult<Box<dyn std::any::Any + Send>> {
    let handler_app = app.clone();
    let handler_root = root.clone();

    let mut debouncer = new_debouncer(
        Duration::from_millis(400),
        None,
        move |result: DebounceEventResult| {
            let Ok(events) = result else { return };
            let changed: Vec<PathBuf> = events
                .iter()
                .flat_map(|e| e.paths.clone())
                .filter(|p| {
                    p.extension()
                        .map(|e| e.eq_ignore_ascii_case("md"))
                        .unwrap_or(false)
                })
                .collect();
            if changed.is_empty() {
                return;
            }

            let state = handler_app.state::<SharedState>();
            let mut touched = false;
            {
                let guard = state.lock().unwrap();
                // Only act if the watcher still belongs to the current vault.
                if guard.root.as_deref() == Some(handler_root.as_path()) {
                    if let Some(db) = guard.db.as_ref() {
                        for p in &changed {
                            let _ = search::reindex_path(db, &handler_root, p);
                        }
                        touched = true;
                    }
                }
            }
            if touched {
                let _ = handler_app.emit("vault-changed", ());
            }
        },
    )?;

    debouncer.watcher().watch(&root, RecursiveMode::Recursive)?;
    debouncer.cache().add_root(&root, RecursiveMode::Recursive);
    Ok(Box::new(debouncer))
}
