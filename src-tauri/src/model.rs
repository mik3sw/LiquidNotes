use serde::{Deserialize, Serialize};

/// YAML frontmatter stored at the top of every note `.md` file.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct NoteFrontmatter {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

/// A fully-loaded note: metadata + markdown body (frontmatter stripped).
#[derive(Debug, Clone, Serialize)]
pub struct Note {
    /// Path relative to the vault root, posix-style (e.g. `notes/work/idea.md`).
    pub path: String,
    pub frontmatter: NoteFrontmatter,
    pub body: String,
}

/// A node in the vault file tree. Folders nest; notes are leaves.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum TreeNode {
    Folder {
        name: String,
        path: String,
        children: Vec<TreeNode>,
    },
    Note {
        name: String,
        path: String,
        title: String,
    },
}

/// Basic info about an opened vault, returned to the frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VaultInfo {
    pub id: String,
    pub name: String,
    pub path: String,
}

/// A single full-text search hit.
#[derive(Debug, Clone, Serialize)]
pub struct SearchHit {
    pub path: String,
    pub title: String,
    pub snippet: String,
}

// --- Boards / tasks ------------------------------------------------------

/// A kanban board: an ordered set of columns holding tasks.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Board {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub columns: Vec<Column>,
    #[serde(default)]
    pub order: u32,
}

/// A status column within a board (e.g. "To do", "Doing", "Done").
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Column {
    pub id: String,
    pub name: String,
}

/// A task = a kanban card. Belongs to a board + column; may carry a due date
/// and a reminder that drives an OS notification.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub id: String,
    pub board_id: String,
    pub column_id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub order: u32,
    #[serde(default)]
    pub due: Option<String>,
    #[serde(default)]
    pub remind_at: Option<String>,
    #[serde(default)]
    pub reminded: bool,
    #[serde(default)]
    pub done: bool,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

/// The whole boards document persisted at `<vault>/.noteapp/boards.json`.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BoardsData {
    #[serde(default)]
    pub boards: Vec<Board>,
    #[serde(default)]
    pub tasks: Vec<Task>,
}

/// Partial update for a task; only `Some` fields are applied. A nested
/// `Option<Option<String>>` lets the frontend explicitly clear `due`/`remind_at`
/// (outer Some = "field present", inner None = "set to null").
#[derive(Debug, Clone, Deserialize, Default)]
pub struct TaskPatch {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub body: Option<String>,
    #[serde(default)]
    pub done: Option<bool>,
    #[serde(default)]
    pub reminded: Option<bool>,
    #[serde(default, deserialize_with = "double_option")]
    pub due: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    pub remind_at: Option<Option<String>>,
}

/// Deserialize a present-but-maybe-null field into `Some(inner)`, absent into
/// `None`, so callers can distinguish "leave unchanged" from "clear to null".
fn double_option<'de, D>(deserializer: D) -> Result<Option<Option<String>>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Ok(Some(Option::deserialize(deserializer)?))
}

// --- Calendar / events ---------------------------------------------------

/// A calendar event. `start`/`end` are RFC3339 strings; for `all_day` events
/// only the date part is meaningful. May carry a reminder that drives an OS
/// notification (mirrors `Task`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Event {
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub start: String,
    #[serde(default)]
    pub end: Option<String>,
    #[serde(default)]
    pub all_day: bool,
    #[serde(default)]
    pub remind_at: Option<String>,
    #[serde(default)]
    pub reminded: bool,
    #[serde(default)]
    pub created: String,
    #[serde(default)]
    pub updated: String,
}

/// The whole calendar document persisted at `<vault>/.noteapp/events.json`.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct EventsData {
    #[serde(default)]
    pub events: Vec<Event>,
}

/// Partial update for an event; only `Some` fields are applied. `end`/`remind_at`
/// use the same nested-`Option` trick as `TaskPatch` to allow explicit clearing.
#[derive(Debug, Clone, Deserialize, Default)]
pub struct EventPatch {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub location: Option<String>,
    #[serde(default)]
    pub start: Option<String>,
    #[serde(default)]
    pub all_day: Option<bool>,
    #[serde(default)]
    pub reminded: Option<bool>,
    #[serde(default, deserialize_with = "double_option")]
    pub end: Option<Option<String>>,
    #[serde(default, deserialize_with = "double_option")]
    pub remind_at: Option<Option<String>>,
}
