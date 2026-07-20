use crate::error::{AppError, AppResult};
use crate::model::{TreeNode, VaultInfo};
use crate::notes::{derive_title, parse_note};
use crate::search;
use crate::settings;
use crate::state::{relativize, SharedState};
use crate::watcher;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, State};

/// Per-vault config committed to the repo at `.noteapp/config.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct VaultConfig {
    id: String,
    name: String,
}

fn config_path(root: &Path) -> PathBuf {
    root.join(".noteapp").join("config.json")
}

fn read_config(root: &Path) -> AppResult<VaultConfig> {
    let raw = std::fs::read_to_string(config_path(root))?;
    Ok(serde_json::from_str(&raw)?)
}

/// Read the vault config, or **adopt** the folder as a new vault if it has none:
/// creates `notes/` and `.noteapp/config.json`. This lets "Open" work on any
/// folder — a fresh directory, an existing notes folder, or a cloned repo whose
/// config was somehow stripped.
fn ensure_config(root: &Path, name: Option<String>) -> AppResult<VaultConfig> {
    if config_path(root).exists() {
        return read_config(root);
    }
    std::fs::create_dir_all(root.join("notes"))?;
    std::fs::create_dir_all(root.join(".noteapp"))?;
    let name = name
        .filter(|n| !n.trim().is_empty())
        .or_else(|| root.file_name().map(|s| s.to_string_lossy().to_string()))
        .unwrap_or_else(|| "Vault".to_string());
    let cfg = VaultConfig {
        id: uuid::Uuid::new_v4().to_string(),
        name,
    };
    std::fs::write(config_path(root), serde_json::to_string_pretty(&cfg)?)?;
    Ok(cfg)
}

fn app_data_dir(app: &AppHandle) -> AppResult<PathBuf> {
    Ok(app.path().app_data_dir()?)
}

/// Core "open" routine shared by create + open commands. Loads config, opens
/// the FTS index, rebuilds it, swaps the live watcher, and records the vault.
fn open_internal(app: &AppHandle, state: &SharedState, root: PathBuf) -> AppResult<VaultInfo> {
    if !root.is_dir() {
        return Err(AppError::msg("vault path is not a directory"));
    }
    let cfg = ensure_config(&root, None)?;
    let data_dir = app_data_dir(app)?;
    let db = search::open_db(&settings::index_path(&data_dir, &cfg.id))?;
    search::reindex_all(&db, &root)?;

    // Start a fresh watcher before taking the lock's long-lived borrow.
    let new_watcher = watcher::start(app.clone(), root.clone())?;

    {
        let mut guard = state.lock().unwrap();
        guard.watcher = None; // drop old watcher (stops watching old root)
        guard.root = Some(root.clone());
        guard.id = Some(cfg.id.clone());
        guard.db = Some(db);
        guard.watcher = Some(new_watcher);
    }

    let info = VaultInfo {
        id: cfg.id,
        name: cfg.name,
        path: root.to_string_lossy().to_string(),
    };
    settings::remember_vault(&data_dir, &info)?;
    Ok(info)
}

#[tauri::command]
pub fn create_vault(
    app: AppHandle,
    state: State<'_, SharedState>,
    path: String,
    name: Option<String>,
) -> AppResult<VaultInfo> {
    let root = PathBuf::from(&path);
    // Create dirs + config (honoring the given name) without clobbering an
    // existing vault; open_internal re-reads whatever is on disk.
    ensure_config(&root, name)?;
    open_internal(&app, &state, root)
}

#[tauri::command]
pub fn open_vault(
    app: AppHandle,
    state: State<'_, SharedState>,
    path: String,
) -> AppResult<VaultInfo> {
    open_internal(&app, &state, PathBuf::from(path))
}

#[tauri::command]
pub fn list_vaults(app: AppHandle) -> AppResult<Vec<VaultInfo>> {
    let data_dir = app_data_dir(&app)?;
    Ok(settings::load(&data_dir)?.vaults)
}

/// Re-open the vault that was last used, if its folder still exists. Called on
/// startup so the user doesn't have to pick a folder every time.
#[tauri::command]
pub fn open_last_vault(
    app: AppHandle,
    state: State<'_, SharedState>,
) -> AppResult<Option<VaultInfo>> {
    let data_dir = app_data_dir(&app)?;
    let settings = settings::load(&data_dir)?;
    let Some(last) = settings.last_opened else {
        return Ok(None);
    };
    let Some(vault) = settings.vaults.iter().find(|v| v.id == last) else {
        return Ok(None);
    };
    let path = PathBuf::from(&vault.path);
    if !path.is_dir() {
        return Ok(None);
    }
    Ok(Some(open_internal(&app, &state, path)?))
}

#[tauri::command]
pub fn get_open_vault(state: State<'_, SharedState>) -> AppResult<Option<VaultInfo>> {
    let guard = state.lock().unwrap();
    match (&guard.root, &guard.id) {
        (Some(root), Some(id)) => {
            let name = read_config(root)
                .map(|c| c.name)
                .unwrap_or_else(|_| "Vault".into());
            Ok(Some(VaultInfo {
                id: id.clone(),
                name,
                path: root.to_string_lossy().to_string(),
            }))
        }
        _ => Ok(None),
    }
}

fn build_tree(root: &Path, dir: &Path) -> AppResult<Vec<TreeNode>> {
    let mut folders: Vec<TreeNode> = Vec::new();
    let mut notes: Vec<TreeNode> = Vec::new();

    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let p = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let rel = relativize(root, &p).unwrap_or_default();
        if p.is_dir() {
            folders.push(TreeNode::Folder {
                name,
                path: rel,
                children: build_tree(root, &p)?,
            });
        } else if p.extension().map(|e| e == "md").unwrap_or(false) {
            let title = std::fs::read_to_string(&p)
                .map(|c| {
                    let (fm, body) = parse_note(&c);
                    derive_title(&fm, &body, &p)
                })
                .unwrap_or_else(|_| name.clone());
            notes.push(TreeNode::Note { name, path: rel, title });
        }
    }

    let key = |n: &TreeNode| match n {
        TreeNode::Folder { name, .. } => name.to_lowercase(),
        TreeNode::Note { title, .. } => title.to_lowercase(),
    };
    folders.sort_by_key(|n| key(n));
    notes.sort_by_key(|n| key(n));
    folders.extend(notes);
    Ok(folders)
}

#[tauri::command]
pub fn vault_tree(state: State<'_, SharedState>) -> AppResult<Vec<TreeNode>> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;
    let notes_dir = root.join("notes");
    if !notes_dir.exists() {
        return Ok(vec![]);
    }
    build_tree(&root, &notes_dir)
}
