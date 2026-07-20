use crate::error::{AppError, AppResult};
use crate::model::{Event, EventPatch, EventsData};
use crate::state::SharedState;
use chrono::Utc;
use std::path::{Path, PathBuf};
use tauri::State;
use uuid::Uuid;

// --- persistence ---------------------------------------------------------

/// Events live inside the vault so they are git-versioned with the notes:
/// `<vault>/.noteapp/events.json`.
fn events_path(root: &Path) -> PathBuf {
    root.join(".noteapp").join("events.json")
}

pub(crate) fn load(root: &Path) -> AppResult<EventsData> {
    let path = events_path(root);
    if !path.exists() {
        return Ok(EventsData::default());
    }
    let raw = std::fs::read_to_string(&path)?;
    Ok(serde_json::from_str(&raw).unwrap_or_default())
}

pub(crate) fn save(root: &Path, doc: &EventsData) -> AppResult<()> {
    let dir = root.join(".noteapp");
    std::fs::create_dir_all(&dir)?;
    std::fs::write(events_path(root), serde_json::to_string_pretty(doc)?)?;
    Ok(())
}

fn now_iso() -> String {
    Utc::now().to_rfc3339()
}

fn new_id() -> String {
    Uuid::new_v4().to_string()
}

// --- core operations (take a plain root path; unit-testable) -------------

pub(crate) fn create_event(
    root: &Path,
    title: &str,
    start: &str,
    all_day: bool,
) -> AppResult<Event> {
    let mut doc = load(root)?;
    let now = now_iso();
    let event = Event {
        id: new_id(),
        title: title.trim().to_string(),
        description: String::new(),
        location: String::new(),
        start: start.to_string(),
        end: None,
        all_day,
        remind_at: None,
        reminded: false,
        created: now.clone(),
        updated: now,
    };
    doc.events.push(event.clone());
    save(root, &doc)?;
    Ok(event)
}

pub(crate) fn update_event(root: &Path, id: &str, patch: EventPatch) -> AppResult<Event> {
    let mut doc = load(root)?;
    let event = doc
        .events
        .iter_mut()
        .find(|e| e.id == id)
        .ok_or_else(|| AppError::msg("event not found"))?;
    if let Some(title) = patch.title {
        event.title = title;
    }
    if let Some(description) = patch.description {
        event.description = description;
    }
    if let Some(location) = patch.location {
        event.location = location;
    }
    if let Some(start) = patch.start {
        event.start = start;
    }
    if let Some(all_day) = patch.all_day {
        event.all_day = all_day;
    }
    if let Some(end) = patch.end {
        event.end = end;
    }
    if let Some(remind_at) = patch.remind_at {
        // A changed reminder should fire again.
        event.remind_at = remind_at;
        event.reminded = false;
    }
    if let Some(reminded) = patch.reminded {
        event.reminded = reminded;
    }
    event.updated = now_iso();
    let result = event.clone();
    save(root, &doc)?;
    Ok(result)
}

pub(crate) fn delete_event(root: &Path, id: &str) -> AppResult<()> {
    let mut doc = load(root)?;
    doc.events.retain(|e| e.id != id);
    save(root, &doc)
}

// --- helpers -------------------------------------------------------------

fn vault_root(state: &State<'_, SharedState>) -> AppResult<PathBuf> {
    state.lock().unwrap().require_root()
}

// --- Tauri command wrappers ---------------------------------------------

#[tauri::command]
pub fn events_load(state: State<'_, SharedState>) -> AppResult<EventsData> {
    load(&vault_root(&state)?)
}

#[tauri::command]
pub fn event_create(
    state: State<'_, SharedState>,
    title: String,
    start: String,
    all_day: bool,
) -> AppResult<Event> {
    create_event(&vault_root(&state)?, &title, &start, all_day)
}

#[tauri::command]
pub fn event_update(
    state: State<'_, SharedState>,
    id: String,
    patch: EventPatch,
) -> AppResult<Event> {
    update_event(&vault_root(&state)?, &id, patch)
}

#[tauri::command]
pub fn event_delete(state: State<'_, SharedState>, id: String) -> AppResult<()> {
    delete_event(&vault_root(&state)?, &id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn event_lifecycle_persists() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();

        // Create an all-day event.
        let ev = create_event(root, "Launch", "2026-07-20T00:00:00Z", true).unwrap();
        assert!(ev.all_day);
        assert!(ev.end.is_none());

        // Give it an end time, a location and a reminder.
        update_event(
            root,
            &ev.id,
            EventPatch {
                all_day: Some(false),
                location: Some("Office".to_string()),
                end: Some(Some("2026-07-20T11:00:00Z".to_string())),
                remind_at: Some(Some("2026-07-20T09:45:00Z".to_string())),
                ..Default::default()
            },
        )
        .unwrap();

        // Reload from disk and assert everything persisted.
        let doc = load(root).unwrap();
        assert_eq!(doc.events.len(), 1);
        let stored = &doc.events[0];
        assert!(!stored.all_day);
        assert_eq!(stored.location, "Office");
        assert_eq!(stored.end.as_deref(), Some("2026-07-20T11:00:00Z"));
        assert_eq!(stored.remind_at.as_deref(), Some("2026-07-20T09:45:00Z"));
        assert!(!stored.reminded);

        // Clearing the reminder via an explicit null.
        update_event(
            root,
            &ev.id,
            EventPatch {
                remind_at: Some(None),
                ..Default::default()
            },
        )
        .unwrap();
        let doc = load(root).unwrap();
        assert!(doc.events[0].remind_at.is_none());

        // Deleting removes it.
        delete_event(root, &ev.id).unwrap();
        let doc = load(root).unwrap();
        assert!(doc.events.is_empty());
    }
}
