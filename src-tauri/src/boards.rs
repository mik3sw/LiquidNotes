use crate::error::{AppError, AppResult};
use crate::model::{Board, BoardsData, Column, Task, TaskPatch};
use crate::state::SharedState;
use chrono::Utc;
use std::path::{Path, PathBuf};
use tauri::State;
use uuid::Uuid;

// --- persistence ---------------------------------------------------------

/// Boards live inside the vault so they are git-versioned with the notes:
/// `<vault>/.noteapp/boards.json`.
fn boards_path(root: &Path) -> PathBuf {
    root.join(".noteapp").join("boards.json")
}

pub(crate) fn load(root: &Path) -> AppResult<BoardsData> {
    let path = boards_path(root);
    if !path.exists() {
        return Ok(BoardsData::default());
    }
    let raw = std::fs::read_to_string(&path)?;
    Ok(serde_json::from_str(&raw).unwrap_or_default())
}

pub(crate) fn save(root: &Path, doc: &BoardsData) -> AppResult<()> {
    let dir = root.join(".noteapp");
    std::fs::create_dir_all(&dir)?;
    std::fs::write(boards_path(root), serde_json::to_string_pretty(doc)?)?;
    Ok(())
}

fn now_iso() -> String {
    Utc::now().to_rfc3339()
}

fn new_id() -> String {
    Uuid::new_v4().to_string()
}

/// Renumber a column's tasks to a contiguous 0..n by their current order.
fn resequence(tasks: &mut [Task], board_id: &str, column_id: &str) {
    let mut ids: Vec<(u32, String)> = tasks
        .iter()
        .filter(|t| t.board_id == board_id && t.column_id == column_id)
        .map(|t| (t.order, t.id.clone()))
        .collect();
    ids.sort_by_key(|(o, _)| *o);
    for (i, (_, id)) in ids.iter().enumerate() {
        if let Some(t) = tasks.iter_mut().find(|t| &t.id == id) {
            t.order = i as u32;
        }
    }
}

// --- core operations (take a plain root path; unit-testable) -------------

pub(crate) fn create_board(root: &Path, name: &str) -> AppResult<Board> {
    let mut doc = load(root)?;
    let board = Board {
        id: new_id(),
        name: name.trim().to_string(),
        columns: ["To do", "Doing", "Done"]
            .iter()
            .map(|n| Column {
                id: new_id(),
                name: n.to_string(),
            })
            .collect(),
        order: doc.boards.len() as u32,
    };
    doc.boards.push(board.clone());
    save(root, &doc)?;
    Ok(board)
}

pub(crate) fn rename_board(root: &Path, id: &str, name: &str) -> AppResult<()> {
    let mut doc = load(root)?;
    let board = doc
        .boards
        .iter_mut()
        .find(|b| b.id == id)
        .ok_or_else(|| AppError::msg("board not found"))?;
    board.name = name.trim().to_string();
    save(root, &doc)
}

pub(crate) fn delete_board(root: &Path, id: &str) -> AppResult<()> {
    let mut doc = load(root)?;
    doc.boards.retain(|b| b.id != id);
    doc.tasks.retain(|t| t.board_id != id);
    save(root, &doc)
}

pub(crate) fn add_column(root: &Path, board_id: &str, name: &str) -> AppResult<Column> {
    let mut doc = load(root)?;
    let board = doc
        .boards
        .iter_mut()
        .find(|b| b.id == board_id)
        .ok_or_else(|| AppError::msg("board not found"))?;
    let column = Column {
        id: new_id(),
        name: name.trim().to_string(),
    };
    board.columns.push(column.clone());
    save(root, &doc)?;
    Ok(column)
}

pub(crate) fn rename_column(
    root: &Path,
    board_id: &str,
    column_id: &str,
    name: &str,
) -> AppResult<()> {
    let mut doc = load(root)?;
    let board = doc
        .boards
        .iter_mut()
        .find(|b| b.id == board_id)
        .ok_or_else(|| AppError::msg("board not found"))?;
    let column = board
        .columns
        .iter_mut()
        .find(|c| c.id == column_id)
        .ok_or_else(|| AppError::msg("column not found"))?;
    column.name = name.trim().to_string();
    save(root, &doc)
}

pub(crate) fn delete_column(root: &Path, board_id: &str, column_id: &str) -> AppResult<()> {
    let mut doc = load(root)?;
    let board = doc
        .boards
        .iter_mut()
        .find(|b| b.id == board_id)
        .ok_or_else(|| AppError::msg("board not found"))?;
    board.columns.retain(|c| c.id != column_id);
    doc.tasks
        .retain(|t| !(t.board_id == board_id && t.column_id == column_id));
    save(root, &doc)
}

pub(crate) fn reorder_columns(
    root: &Path,
    board_id: &str,
    ordered_ids: &[String],
) -> AppResult<()> {
    let mut doc = load(root)?;
    let board = doc
        .boards
        .iter_mut()
        .find(|b| b.id == board_id)
        .ok_or_else(|| AppError::msg("board not found"))?;
    board.columns.sort_by_key(|c| {
        ordered_ids
            .iter()
            .position(|id| id == &c.id)
            .unwrap_or(usize::MAX)
    });
    save(root, &doc)
}

pub(crate) fn create_task(
    root: &Path,
    board_id: &str,
    column_id: &str,
    title: &str,
) -> AppResult<Task> {
    let mut doc = load(root)?;
    if !doc.boards.iter().any(|b| b.id == board_id) {
        return Err(AppError::msg("board not found"));
    }
    let order = doc
        .tasks
        .iter()
        .filter(|t| t.board_id == board_id && t.column_id == column_id)
        .count() as u32;
    let now = now_iso();
    let task = Task {
        id: new_id(),
        board_id: board_id.to_string(),
        column_id: column_id.to_string(),
        title: title.trim().to_string(),
        body: String::new(),
        order,
        due: None,
        remind_at: None,
        reminded: false,
        done: false,
        created: now.clone(),
        updated: now,
    };
    doc.tasks.push(task.clone());
    save(root, &doc)?;
    Ok(task)
}

pub(crate) fn update_task(root: &Path, id: &str, patch: TaskPatch) -> AppResult<Task> {
    let mut doc = load(root)?;
    let task = doc
        .tasks
        .iter_mut()
        .find(|t| t.id == id)
        .ok_or_else(|| AppError::msg("task not found"))?;
    if let Some(title) = patch.title {
        task.title = title;
    }
    if let Some(body) = patch.body {
        task.body = body;
    }
    if let Some(done) = patch.done {
        task.done = done;
    }
    if let Some(due) = patch.due {
        task.due = due;
    }
    if let Some(remind_at) = patch.remind_at {
        // A changed reminder should fire again.
        task.remind_at = remind_at;
        task.reminded = false;
    }
    if let Some(reminded) = patch.reminded {
        task.reminded = reminded;
    }
    task.updated = now_iso();
    let result = task.clone();
    save(root, &doc)?;
    Ok(result)
}

pub(crate) fn move_task(root: &Path, id: &str, column_id: &str, order: u32) -> AppResult<()> {
    let mut doc = load(root)?;
    let idx = doc
        .tasks
        .iter()
        .position(|t| t.id == id)
        .ok_or_else(|| AppError::msg("task not found"))?;
    let board_id = doc.tasks[idx].board_id.clone();
    let old_column = doc.tasks[idx].column_id.clone();
    doc.tasks[idx].column_id = column_id.to_string();
    doc.tasks[idx].updated = now_iso();

    // Rebuild the destination column order, inserting the moved task at `order`.
    let mut dest: Vec<(u32, String)> = doc
        .tasks
        .iter()
        .filter(|t| t.board_id == board_id && t.column_id == column_id && t.id != id)
        .map(|t| (t.order, t.id.clone()))
        .collect();
    dest.sort_by_key(|(o, _)| *o);
    let mut ids: Vec<String> = dest.into_iter().map(|(_, i)| i).collect();
    let pos = (order as usize).min(ids.len());
    ids.insert(pos, id.to_string());
    for (i, tid) in ids.iter().enumerate() {
        if let Some(t) = doc.tasks.iter_mut().find(|t| &t.id == tid) {
            t.order = i as u32;
        }
    }
    if old_column != column_id {
        resequence(&mut doc.tasks, &board_id, &old_column);
    }
    save(root, &doc)
}

pub(crate) fn delete_task(root: &Path, id: &str) -> AppResult<()> {
    let mut doc = load(root)?;
    doc.tasks.retain(|t| t.id != id);
    save(root, &doc)
}

// --- helpers -------------------------------------------------------------

fn vault_root(state: &State<'_, SharedState>) -> AppResult<PathBuf> {
    state.lock().unwrap().require_root()
}

// --- Tauri command wrappers ---------------------------------------------

#[tauri::command]
pub fn boards_load(state: State<'_, SharedState>) -> AppResult<BoardsData> {
    load(&vault_root(&state)?)
}

#[tauri::command]
pub fn board_create(state: State<'_, SharedState>, name: String) -> AppResult<Board> {
    create_board(&vault_root(&state)?, &name)
}

#[tauri::command]
pub fn board_rename(state: State<'_, SharedState>, id: String, name: String) -> AppResult<()> {
    rename_board(&vault_root(&state)?, &id, &name)
}

#[tauri::command]
pub fn board_delete(state: State<'_, SharedState>, id: String) -> AppResult<()> {
    delete_board(&vault_root(&state)?, &id)
}

#[tauri::command]
pub fn column_add(
    state: State<'_, SharedState>,
    board_id: String,
    name: String,
) -> AppResult<Column> {
    add_column(&vault_root(&state)?, &board_id, &name)
}

#[tauri::command]
pub fn column_rename(
    state: State<'_, SharedState>,
    board_id: String,
    column_id: String,
    name: String,
) -> AppResult<()> {
    rename_column(&vault_root(&state)?, &board_id, &column_id, &name)
}

#[tauri::command]
pub fn column_delete(
    state: State<'_, SharedState>,
    board_id: String,
    column_id: String,
) -> AppResult<()> {
    delete_column(&vault_root(&state)?, &board_id, &column_id)
}

#[tauri::command]
pub fn column_reorder(
    state: State<'_, SharedState>,
    board_id: String,
    ordered_ids: Vec<String>,
) -> AppResult<()> {
    reorder_columns(&vault_root(&state)?, &board_id, &ordered_ids)
}

#[tauri::command]
pub fn task_create(
    state: State<'_, SharedState>,
    board_id: String,
    column_id: String,
    title: String,
) -> AppResult<Task> {
    create_task(&vault_root(&state)?, &board_id, &column_id, &title)
}

#[tauri::command]
pub fn task_update(
    state: State<'_, SharedState>,
    id: String,
    patch: TaskPatch,
) -> AppResult<Task> {
    update_task(&vault_root(&state)?, &id, patch)
}

#[tauri::command]
pub fn task_move(
    state: State<'_, SharedState>,
    id: String,
    column_id: String,
    order: u32,
) -> AppResult<()> {
    move_task(&vault_root(&state)?, &id, &column_id, order)
}

#[tauri::command]
pub fn task_delete(state: State<'_, SharedState>, id: String) -> AppResult<()> {
    delete_task(&vault_root(&state)?, &id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn board_task_lifecycle_persists() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();

        // Create a board with the seeded columns.
        let board = create_board(root, "Work").unwrap();
        assert_eq!(board.columns.len(), 3);
        let todo = board.columns[0].id.clone();
        let doing = board.columns[1].id.clone();

        // Add two tasks to "To do".
        let t1 = create_task(root, &board.id, &todo, "First").unwrap();
        let t2 = create_task(root, &board.id, &todo, "Second").unwrap();
        assert_eq!(t1.order, 0);
        assert_eq!(t2.order, 1);

        // Move the second task to the front of "Doing".
        move_task(root, &t2.id, &doing, 0).unwrap();

        // Set a reminder on the first task.
        update_task(
            root,
            &t1.id,
            TaskPatch {
                remind_at: Some(Some("2026-07-18T10:00:00Z".to_string())),
                ..Default::default()
            },
        )
        .unwrap();

        // Reload from disk and assert everything persisted.
        let doc = load(root).unwrap();
        assert_eq!(doc.boards.len(), 1);
        let moved = doc.tasks.iter().find(|t| t.id == t2.id).unwrap();
        assert_eq!(moved.column_id, doing);
        assert_eq!(moved.order, 0);
        let reminded = doc.tasks.iter().find(|t| t.id == t1.id).unwrap();
        assert_eq!(reminded.remind_at.as_deref(), Some("2026-07-18T10:00:00Z"));
        assert!(!reminded.reminded);
        // "To do" resequenced after the move: t1 is now the only one, order 0.
        assert_eq!(reminded.order, 0);

        // Clearing the reminder via an explicit null.
        update_task(
            root,
            &t1.id,
            TaskPatch {
                remind_at: Some(None),
                ..Default::default()
            },
        )
        .unwrap();
        let doc = load(root).unwrap();
        assert!(doc
            .tasks
            .iter()
            .find(|t| t.id == t1.id)
            .unwrap()
            .remind_at
            .is_none());

        // Deleting the board drops its tasks.
        delete_board(root, &board.id).unwrap();
        let doc = load(root).unwrap();
        assert!(doc.boards.is_empty());
        assert!(doc.tasks.is_empty());
    }
}
