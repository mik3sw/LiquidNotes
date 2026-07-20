use crate::error::{AppError, AppResult};
use crate::model::{Note, NoteFrontmatter};
use crate::search;
use crate::state::{relativize, resolve_in_vault, SharedState};
use chrono::Utc;
use std::path::Path;
use tauri::State;

/// Split raw file content into (frontmatter, body). If there is no valid
/// frontmatter block the whole content is treated as body.
pub fn parse_note(content: &str) -> (NoteFrontmatter, String) {
    if let Some(rest) = content.strip_prefix("---\n") {
        if let Some(end) = rest.find("\n---") {
            let yaml = &rest[..end];
            let after = &rest[end + 4..]; // skip "\n---"
            let body = after.strip_prefix('\n').unwrap_or(after);
            let body = body.strip_prefix('\n').unwrap_or(body);
            let fm: NoteFrontmatter = serde_yaml::from_str(yaml).unwrap_or_default();
            return (fm, body.to_string());
        }
    }
    (NoteFrontmatter::default(), content.to_string())
}

/// Serialize frontmatter + body back into file content.
pub fn serialize_note(fm: &NoteFrontmatter, body: &str) -> AppResult<String> {
    let yaml = serde_yaml::to_string(fm)?;
    Ok(format!("---\n{yaml}---\n\n{body}"))
}

/// Best-effort title: frontmatter title, else first `# heading`, else filename.
pub fn derive_title(fm: &NoteFrontmatter, body: &str, path: &Path) -> String {
    if !fm.title.trim().is_empty() {
        return fm.title.clone();
    }
    for line in body.lines() {
        let t = line.trim();
        if let Some(h) = t.strip_prefix("# ") {
            return h.trim().to_string();
        }
    }
    path.file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "Untitled".into())
}

fn now_iso() -> String {
    Utc::now().to_rfc3339()
}

#[tauri::command]
pub fn read_note(state: State<'_, SharedState>, path: String) -> AppResult<Note> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;
    let abs = resolve_in_vault(&root, &path)?;
    let content = std::fs::read_to_string(&abs)?;
    let (frontmatter, body) = parse_note(&content);
    Ok(Note {
        path,
        frontmatter,
        body,
    })
}

#[tauri::command]
pub fn write_note(state: State<'_, SharedState>, path: String, body: String) -> AppResult<Note> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;
    let abs = resolve_in_vault(&root, &path)?;

    // Preserve existing frontmatter; refresh `updated`.
    let mut fm = if abs.exists() {
        let existing = std::fs::read_to_string(&abs)?;
        parse_note(&existing).0
    } else {
        NoteFrontmatter::default()
    };
    if fm.id.is_empty() {
        fm.id = uuid::Uuid::new_v4().to_string();
    }
    if fm.created.is_empty() {
        fm.created = now_iso();
    }
    fm.updated = now_iso();
    fm.title = derive_title(&fm, &body, &abs);

    if let Some(parent) = abs.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let content = serialize_note(&fm, &body)?;
    std::fs::write(&abs, &content)?;

    let db = guard.require_db()?;
    search::reindex_path(db, &root, &abs)?;

    Ok(Note {
        path,
        frontmatter: fm,
        body,
    })
}

#[tauri::command]
pub fn create_note(
    state: State<'_, SharedState>,
    folder: String,
    title: String,
) -> AppResult<Note> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;

    let title = if title.trim().is_empty() {
        "Untitled".to_string()
    } else {
        title.trim().to_string()
    };
    let base_slug = {
        let s = slug::slugify(&title);
        if s.is_empty() {
            "untitled".to_string()
        } else {
            s
        }
    };

    // Ensure a unique filename within the folder.
    let folder_abs = resolve_in_vault(&root, &folder)?;
    std::fs::create_dir_all(&folder_abs)?;
    let mut candidate = format!("{base_slug}.md");
    let mut n = 1;
    while folder_abs.join(&candidate).exists() {
        n += 1;
        candidate = format!("{base_slug}-{n}.md");
    }
    let rel = if folder.is_empty() {
        candidate.clone()
    } else {
        format!("{}/{}", folder.trim_end_matches('/'), candidate)
    };
    let abs = resolve_in_vault(&root, &rel)?;

    let fm = NoteFrontmatter {
        id: uuid::Uuid::new_v4().to_string(),
        title: title.clone(),
        created: now_iso(),
        updated: now_iso(),
        tags: vec![],
    };
    let body = format!("# {title}\n\n");
    let content = serialize_note(&fm, &body)?;
    std::fs::write(&abs, &content)?;

    let db = guard.require_db()?;
    search::reindex_path(db, &root, &abs)?;

    Ok(Note {
        path: rel,
        frontmatter: fm,
        body,
    })
}

#[tauri::command]
pub fn rename_note(
    state: State<'_, SharedState>,
    path: String,
    new_title: String,
) -> AppResult<Note> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;
    let abs = resolve_in_vault(&root, &path)?;
    let content = std::fs::read_to_string(&abs)?;
    let (mut fm, body) = parse_note(&content);
    fm.title = new_title.trim().to_string();
    fm.updated = now_iso();
    let new_content = serialize_note(&fm, &body)?;
    std::fs::write(&abs, &new_content)?;

    let db = guard.require_db()?;
    search::reindex_path(db, &root, &abs)?;

    Ok(Note {
        path,
        frontmatter: fm,
        body,
    })
}

#[tauri::command]
pub fn move_note(state: State<'_, SharedState>, path: String, dest: String) -> AppResult<String> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;
    let src = resolve_in_vault(&root, &path)?;
    let dst = resolve_in_vault(&root, &dest)?;
    if dst == src {
        return Ok(dest);
    }
    if dst.exists() {
        return Err(AppError::msg("a note with that name already exists here"));
    }
    if let Some(parent) = dst.parent() {
        std::fs::create_dir_all(parent)?;
    }
    std::fs::rename(&src, &dst)?;

    let db = guard.require_db()?;
    search::remove_path(db, &root, &src)?;
    search::reindex_path(db, &root, &dst)?;

    Ok(relativize(&root, &dst).unwrap_or(dest))
}

#[tauri::command]
pub fn move_folder(state: State<'_, SharedState>, path: String, dest: String) -> AppResult<String> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;
    let src = resolve_in_vault(&root, &path)?;
    let dst = resolve_in_vault(&root, &dest)?;
    if dst == src {
        return Ok(dest);
    }
    // Refuse to move a folder into itself or one of its descendants.
    if dst.starts_with(&src) {
        return Err(AppError::msg("cannot move a folder into itself"));
    }
    if dst.exists() {
        return Err(AppError::msg("a folder with that name already exists here"));
    }
    if let Some(parent) = dst.parent() {
        std::fs::create_dir_all(parent)?;
    }
    std::fs::rename(&src, &dst)?;

    // Many notes changed path; rebuild the index.
    let db = guard.require_db()?;
    search::reindex_all(db, &root)?;

    Ok(relativize(&root, &dst).unwrap_or(dest))
}

#[tauri::command]
pub fn delete_note(state: State<'_, SharedState>, path: String) -> AppResult<()> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;
    let abs = resolve_in_vault(&root, &path)?;
    std::fs::remove_file(&abs)?;
    let db = guard.require_db()?;
    search::remove_path(db, &root, &abs)?;
    Ok(())
}

#[tauri::command]
pub fn create_folder(state: State<'_, SharedState>, path: String) -> AppResult<()> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;
    let abs = resolve_in_vault(&root, &path)?;
    std::fs::create_dir_all(&abs)?;
    Ok(())
}

#[tauri::command]
pub fn delete_folder(state: State<'_, SharedState>, path: String) -> AppResult<()> {
    let guard = state.lock().unwrap();
    let root = guard.require_root()?;
    if path.trim().is_empty() {
        return Err(AppError::msg("refusing to delete vault root"));
    }
    let abs = resolve_in_vault(&root, &path)?;
    std::fs::remove_dir_all(&abs)?;
    // Rebuild index since many notes may have vanished.
    let db = guard.require_db()?;
    search::reindex_all(db, &root)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn parses_frontmatter_and_body() {
        let raw = "---\ntitle: Hello\ntags:\n  - a\n  - b\n---\n\n# Hello\n\nBody text.";
        let (fm, body) = parse_note(raw);
        assert_eq!(fm.title, "Hello");
        assert_eq!(fm.tags, vec!["a", "b"]);
        assert_eq!(body, "# Hello\n\nBody text.");
    }

    #[test]
    fn body_without_frontmatter_is_preserved() {
        let raw = "# Just a heading\n\nno frontmatter here";
        let (fm, body) = parse_note(raw);
        assert!(fm.title.is_empty());
        assert_eq!(body, raw);
    }

    #[test]
    fn round_trips() {
        let raw = "---\ntitle: Note\n---\n\nContent line.";
        let (fm, body) = parse_note(raw);
        let out = serialize_note(&fm, &body).unwrap();
        let (fm2, body2) = parse_note(&out);
        assert_eq!(fm.title, fm2.title);
        assert_eq!(body, body2);
    }

    #[test]
    fn derives_title_from_heading_then_filename() {
        let fm = NoteFrontmatter::default();
        assert_eq!(
            derive_title(&fm, "# From Heading\n\nx", &PathBuf::from("a.md")),
            "From Heading"
        );
        assert_eq!(
            derive_title(&fm, "no heading", &PathBuf::from("my-note.md")),
            "my-note"
        );
    }
}
