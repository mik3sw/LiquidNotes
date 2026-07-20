use crate::error::AppResult;
use crate::model::SearchHit;
use crate::notes::{derive_title, parse_note};
use crate::state::{relativize, SharedState};
use rusqlite::Connection;
use std::path::Path;
use tauri::State;
use walkdir::WalkDir;

/// Open (creating if needed) the SQLite FTS5 index at `db_path`.
pub fn open_db(db_path: &Path) -> AppResult<Connection> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let conn = Connection::open(db_path)?;
    conn.execute_batch(
        "CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts
             USING fts5(path UNINDEXED, title, body, tokenize = 'porter unicode61');",
    )?;
    Ok(conn)
}

fn is_markdown(path: &Path) -> bool {
    path.extension()
        .map(|e| e.eq_ignore_ascii_case("md"))
        .unwrap_or(false)
}

/// Remove any indexed rows for a given absolute path.
pub fn remove_path(conn: &Connection, root: &Path, abs: &Path) -> AppResult<()> {
    if let Some(rel) = relativize(root, abs) {
        conn.execute("DELETE FROM notes_fts WHERE path = ?1", [rel])?;
    }
    Ok(())
}

/// Upsert a single note into the index. If the file no longer exists it is
/// removed from the index instead.
pub fn reindex_path(conn: &Connection, root: &Path, abs: &Path) -> AppResult<()> {
    if !is_markdown(abs) {
        return Ok(());
    }
    let Some(rel) = relativize(root, abs) else {
        return Ok(());
    };
    conn.execute("DELETE FROM notes_fts WHERE path = ?1", [&rel])?;
    if !abs.exists() {
        return Ok(());
    }
    let content = std::fs::read_to_string(abs)?;
    let (fm, body) = parse_note(&content);
    let title = derive_title(&fm, &body, abs);
    conn.execute(
        "INSERT INTO notes_fts(path, title, body) VALUES (?1, ?2, ?3)",
        rusqlite::params![rel, title, body],
    )?;
    Ok(())
}

/// Rebuild the whole index by walking the vault's `notes/` tree.
pub fn reindex_all(conn: &Connection, root: &Path) -> AppResult<()> {
    conn.execute("DELETE FROM notes_fts", [])?;
    let notes_dir = root.join("notes");
    if !notes_dir.exists() {
        return Ok(());
    }
    for entry in WalkDir::new(&notes_dir).into_iter().filter_map(|e| e.ok()) {
        let p = entry.path();
        if p.is_file() && is_markdown(p) {
            reindex_path(conn, root, p)?;
        }
    }
    Ok(())
}

/// Turn a raw user query into a safe FTS5 MATCH expression: each alphanumeric
/// token becomes a prefix term, all ANDed together.
fn to_match_query(raw: &str) -> Option<String> {
    let terms: Vec<String> = raw
        .split_whitespace()
        .map(|t| {
            t.chars()
                .filter(|c| c.is_alphanumeric())
                .collect::<String>()
        })
        .filter(|t| !t.is_empty())
        .map(|t| format!("\"{t}\"*"))
        .collect();
    if terms.is_empty() {
        None
    } else {
        Some(terms.join(" AND "))
    }
}

/// Run a full-text query against an open index connection.
pub(crate) fn query_index(conn: &Connection, query: &str) -> AppResult<Vec<SearchHit>> {
    let Some(match_q) = to_match_query(query) else {
        return Ok(vec![]);
    };
    let mut stmt = conn.prepare(
        "SELECT path, title, snippet(notes_fts, 2, '<mark>', '</mark>', '…', 12)
             FROM notes_fts
             WHERE notes_fts MATCH ?1
             ORDER BY rank
             LIMIT 50",
    )?;
    let rows = stmt.query_map([match_q], |row| {
        Ok(SearchHit {
            path: row.get(0)?,
            title: row.get(1)?,
            snippet: row.get(2)?,
        })
    })?;
    let mut hits = Vec::new();
    for r in rows {
        hits.push(r?);
    }
    Ok(hits)
}

#[tauri::command]
pub fn search_notes(state: State<'_, SharedState>, query: String) -> AppResult<Vec<SearchHit>> {
    let guard = state.lock().unwrap();
    let conn = guard.require_db()?;
    query_index(conn, &query)
}

#[tauri::command]
pub fn reindex_vault(state: State<'_, SharedState>) -> AppResult<()> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;
    let conn = guard.require_db()?;
    reindex_all(conn, &root)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn indexes_and_finds_notes() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let notes = root.join("notes");
        std::fs::create_dir_all(notes.join("work")).unwrap();
        std::fs::write(
            notes.join("rust.md"),
            "---\ntitle: Rust tips\n---\n\nBorrow checker and lifetimes.",
        )
        .unwrap();
        std::fs::write(
            notes.join("work/meeting.md"),
            "# Standup\n\nDiscussed the borrow checker migration.",
        )
        .unwrap();

        let conn = open_db(&root.join("index.sqlite")).unwrap();
        reindex_all(&conn, root).unwrap();

        // Prefix + multi-term matching across both notes.
        let hits = query_index(&conn, "borrow").unwrap();
        assert_eq!(hits.len(), 2);

        let hits = query_index(&conn, "lifetim").unwrap();
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].title, "Rust tips");

        // Deleting a file removes it from the index.
        std::fs::remove_file(notes.join("rust.md")).unwrap();
        remove_path(&conn, root, &notes.join("rust.md")).unwrap();
        assert_eq!(query_index(&conn, "lifetim").unwrap().len(), 0);

        // Empty query returns nothing rather than erroring.
        assert!(query_index(&conn, "   ").unwrap().is_empty());
    }
}
