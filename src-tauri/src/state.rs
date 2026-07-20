use crate::error::{AppError, AppResult};
use rusqlite::Connection;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Mutable, process-wide state guarding the currently open vault, its search
/// index connection, and the live filesystem watcher.
#[derive(Default)]
pub struct VaultState {
    pub root: Option<PathBuf>,
    pub id: Option<String>,
    pub db: Option<Connection>,
    /// The debouncer handle is kept alive here; dropping it stops watching.
    pub watcher: Option<Box<dyn std::any::Any + Send>>,
}

pub type SharedState = Mutex<VaultState>;

impl VaultState {
    /// Absolute path to the current vault root, or an error if none is open.
    pub fn require_root(&self) -> AppResult<PathBuf> {
        self.root
            .clone()
            .ok_or_else(|| AppError::msg("no vault is open"))
    }

    /// Borrow the search-index connection, or error if no vault is open.
    pub fn require_db(&self) -> AppResult<&Connection> {
        self.db
            .as_ref()
            .ok_or_else(|| AppError::msg("no vault is open"))
    }
}

/// Resolve a vault-relative posix path against `root`, rejecting traversal
/// outside the vault. Returns an absolute path.
pub fn resolve_in_vault(root: &Path, rel: &str) -> AppResult<PathBuf> {
    let rel = rel.trim_start_matches('/');
    if rel.split('/').any(|c| c == ".." || c == ".") {
        return Err(AppError::msg("invalid path"));
    }
    Ok(root.join(rel))
}

/// Convert an absolute path inside the vault back to a posix relative path.
pub fn relativize(root: &Path, abs: &Path) -> Option<String> {
    let rel = abs.strip_prefix(root).ok()?;
    Some(rel.to_string_lossy().replace('\\', "/"))
}
