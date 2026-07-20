use crate::error::{AppError, AppResult};
use crate::state::SharedState;
use git2::{
    build::CheckoutBuilder, BranchType, Cred, CredentialType, DiffFormat, DiffOptions,
    FetchOptions, IndexAddOption, PushOptions, RemoteCallbacks, Repository, RepositoryInitOptions,
    Signature, StatusOptions,
};
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::State;

const KEYRING_SERVICE: &str = "com.noteapp.dev.git";

#[derive(Debug, Clone, Serialize)]
pub struct StatusEntry {
    pub path: String,
    pub status: String,
    /// True when the change is in the index (staged), false when it is only in
    /// the working tree (unstaged). A path modified after staging appears twice.
    pub staged: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct CommitInfo {
    pub id: String,
    pub short_id: String,
    pub summary: String,
    pub author: String,
    pub time: i64,
    /// Parent commit ids (2+ means this is a merge commit).
    pub parents: Vec<String>,
    /// Branch/tag names that point exactly at this commit (e.g. "main", "origin/main").
    pub refs: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct GitInfo {
    pub is_repo: bool,
    pub branch: Option<String>,
    pub remote: Option<String>,
    pub changed: usize,
}

// --- helpers -------------------------------------------------------------

fn vault_root(state: &State<'_, SharedState>) -> AppResult<PathBuf> {
    let guard = state.lock().unwrap();
    guard.require_root()
}

fn open(root: &Path) -> AppResult<Repository> {
    Ok(Repository::open(root)?)
}

fn signature(repo: &Repository) -> AppResult<Signature<'static>> {
    match repo.signature() {
        Ok(s) => Ok(s),
        Err(_) => Ok(Signature::now("NoteApp", "noteapp@localhost")?),
    }
}

fn extract_host(url: &str) -> Option<String> {
    let after_scheme = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"))
        .or_else(|| url.strip_prefix("ssh://"));
    if let Some(rest) = after_scheme {
        let rest = rest.rsplit('@').next().unwrap_or(rest);
        return rest
            .split('/')
            .next()
            .map(|h| h.split(':').next().unwrap_or(h).to_string());
    }
    if let Some(rest) = url.strip_prefix("git@") {
        return rest.split(':').next().map(|s| s.to_string());
    }
    None
}

/// Auth callbacks: prefer an SSH agent key, else a PAT stored in the OS
/// keychain keyed by host. Never reads plaintext secrets from disk.
fn remote_callbacks() -> RemoteCallbacks<'static> {
    let mut cbs = RemoteCallbacks::new();
    cbs.credentials(|url, username_from_url, allowed| {
        if allowed.contains(CredentialType::SSH_KEY) {
            return Cred::ssh_key_from_agent(username_from_url.unwrap_or("git"));
        }
        if allowed.contains(CredentialType::USER_PASS_PLAINTEXT) {
            let host = extract_host(url).unwrap_or_default();
            if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, &host) {
                if let Ok(token) = entry.get_password() {
                    return Cred::userpass_plaintext(username_from_url.unwrap_or("git"), &token);
                }
            }
            return Err(git2::Error::from_str(
                "no stored token for this host — add one in the Git panel",
            ));
        }
        if allowed.contains(CredentialType::DEFAULT) {
            return Cred::default();
        }
        Err(git2::Error::from_str("no supported authentication method"))
    });
    cbs
}

// --- core, testable operations (take a plain path) -----------------------

pub(crate) fn init_repo(root: &Path) -> AppResult<()> {
    if Repository::open(root).is_ok() {
        return Ok(());
    }
    let mut opts = RepositoryInitOptions::new();
    opts.initial_head("main");
    Repository::init_opts(root, &opts)?;
    Ok(())
}

pub(crate) fn current_branch(repo: &Repository) -> AppResult<String> {
    match repo.head() {
        Ok(head) if head.is_branch() => Ok(head.shorthand().unwrap_or("HEAD").to_string()),
        Ok(_) => Ok("HEAD (detached)".to_string()),
        Err(_) => Ok("main".to_string()), // unborn branch after init
    }
}

pub(crate) fn commit_all(root: &Path, message: &str) -> AppResult<String> {
    if message.trim().is_empty() {
        return Err(AppError::msg("commit message is empty"));
    }
    let repo = open(root)?;
    let mut index = repo.index()?;
    index.add_all(["*"].iter(), IndexAddOption::DEFAULT, None)?;
    index.update_all(["*"].iter(), None)?; // stage deletions of tracked files
    index.write()?;
    write_commit(&repo, &mut index, message)
}

/// Commit exactly what is currently staged in the index — no implicit `add`.
pub(crate) fn commit_index(root: &Path, message: &str) -> AppResult<String> {
    if message.trim().is_empty() {
        return Err(AppError::msg("commit message is empty"));
    }
    let repo = open(root)?;
    let mut index = repo.index()?;
    write_commit(&repo, &mut index, message)
}

/// Write the given index as a tree and commit it onto HEAD.
fn write_commit(repo: &Repository, index: &mut git2::Index, message: &str) -> AppResult<String> {
    let tree = repo.find_tree(index.write_tree()?)?;
    let sig = signature(repo)?;
    let parent = repo.head().ok().and_then(|h| h.peel_to_commit().ok());
    let parents: Vec<&git2::Commit> = parent.iter().collect();
    let oid = repo.commit(Some("HEAD"), &sig, &sig, message, &tree, &parents)?;
    Ok(oid.to_string())
}

/// Stage the given paths (adds/modifications and deletions of tracked files).
pub(crate) fn stage(root: &Path, paths: &[String]) -> AppResult<()> {
    let repo = open(root)?;
    let mut index = repo.index()?;
    let specs: Vec<&str> = paths.iter().map(String::as_str).collect();
    index.add_all(specs.iter(), IndexAddOption::DEFAULT, None)?;
    index.update_all(specs.iter(), None)?; // stage deletions of tracked files
    index.write()?;
    Ok(())
}

/// Unstage the given paths, restoring their index entry to match HEAD (or, on an
/// unborn branch, removing them from the index entirely).
pub(crate) fn unstage(root: &Path, paths: &[String]) -> AppResult<()> {
    let repo = open(root)?;
    let specs: Vec<&str> = paths.iter().map(String::as_str).collect();
    match repo.head().ok().and_then(|h| h.peel_to_commit().ok()) {
        Some(commit) => {
            repo.reset_default(Some(commit.as_object()), specs.iter())?;
        }
        None => {
            let mut index = repo.index()?;
            for p in paths {
                let _ = index.remove_path(Path::new(p));
            }
            index.write()?;
        }
    }
    Ok(())
}

pub(crate) fn list_branches(root: &Path) -> AppResult<Vec<String>> {
    let repo = open(root)?;
    let mut names = Vec::new();
    for b in repo.branches(Some(BranchType::Local))? {
        let (branch, _) = b?;
        if let Some(name) = branch.name()? {
            names.push(name.to_string());
        }
    }
    Ok(names)
}

pub(crate) fn create_branch(root: &Path, name: &str) -> AppResult<()> {
    let repo = open(root)?;
    let commit = repo
        .head()
        .map_err(|_| AppError::msg("make a commit before creating a branch"))?
        .peel_to_commit()?;
    repo.branch(name, &commit, false)?;
    Ok(())
}

pub(crate) fn checkout(root: &Path, name: &str) -> AppResult<()> {
    let repo = open(root)?;
    let (object, reference) = repo.revparse_ext(name)?;
    repo.checkout_tree(&object, Some(CheckoutBuilder::default().safe()))?;
    match reference {
        Some(r) => repo.set_head(r.name().ok_or_else(|| AppError::msg("bad ref name"))?)?,
        None => repo.set_head_detached(object.id())?,
    }
    Ok(())
}

pub(crate) fn log(root: &Path, limit: usize) -> AppResult<Vec<CommitInfo>> {
    let repo = open(root)?;

    // Map every commit oid to the branch/tag names pointing at it.
    let mut refs_by_oid: std::collections::HashMap<git2::Oid, Vec<String>> =
        std::collections::HashMap::new();
    if let Ok(refs) = repo.references() {
        for r in refs.flatten() {
            let name = match r.shorthand() {
                Some(n) if r.is_branch() || r.is_tag() || r.is_remote() => n.to_string(),
                _ => continue,
            };
            if let Some(oid) = r.target() {
                refs_by_oid.entry(oid).or_default().push(name);
            }
        }
    }

    let mut revwalk = match repo.revwalk() {
        Ok(mut rw) => {
            if rw.push_head().is_err() {
                return Ok(vec![]); // unborn branch
            }
            rw
        }
        Err(_) => return Ok(vec![]),
    };
    let mut out = Vec::new();
    for oid in revwalk.by_ref().take(limit) {
        let oid = oid?;
        let commit = repo.find_commit(oid)?;
        let id = commit.id().to_string();
        let mut refs = refs_by_oid.get(&oid).cloned().unwrap_or_default();
        refs.sort();
        let summary = commit.summary().unwrap_or("").to_string();
        let author = commit.author().name().unwrap_or("").to_string();
        let time = commit.time().seconds();
        let parents: Vec<String> = commit.parent_ids().map(|p| p.to_string()).collect();
        out.push(CommitInfo {
            short_id: id.chars().take(7).collect(),
            id,
            summary,
            author,
            time,
            parents,
            refs,
        })
    }
    Ok(out)
}

pub(crate) fn status(root: &Path) -> AppResult<Vec<StatusEntry>> {
    let repo = open(root)?;
    let mut opts = StatusOptions::new();
    opts.include_untracked(true).recurse_untracked_dirs(true);
    let statuses = repo.statuses(Some(&mut opts))?;
    let mut out = Vec::new();
    for e in statuses.iter() {
        let s = e.status();
        let path = e.path().unwrap_or("").to_string();
        if s.is_conflicted() {
            out.push(StatusEntry {
                path,
                status: "conflicted".to_string(),
                staged: false,
            });
            continue;
        }
        // Staged side: how the index differs from HEAD.
        let staged_label = if s.is_index_new() {
            Some("new")
        } else if s.is_index_deleted() {
            Some("deleted")
        } else if s.is_index_renamed() {
            Some("renamed")
        } else if s.is_index_modified() {
            Some("modified")
        } else {
            None
        };
        if let Some(label) = staged_label {
            out.push(StatusEntry {
                path: path.clone(),
                status: label.to_string(),
                staged: true,
            });
        }
        // Unstaged side: how the working tree differs from the index.
        let wt_label = if s.is_wt_new() {
            Some("new")
        } else if s.is_wt_deleted() {
            Some("deleted")
        } else if s.is_wt_renamed() {
            Some("renamed")
        } else if s.is_wt_modified() {
            Some("modified")
        } else {
            None
        };
        if let Some(label) = wt_label {
            out.push(StatusEntry {
                path,
                status: label.to_string(),
                staged: false,
            });
        }
    }
    Ok(out)
}

// --- Tauri command wrappers ---------------------------------------------

#[tauri::command]
pub fn git_info(state: State<'_, SharedState>) -> AppResult<GitInfo> {
    let root = vault_root(&state)?;
    let Ok(repo) = open(&root) else {
        return Ok(GitInfo {
            is_repo: false,
            branch: None,
            remote: None,
            changed: 0,
        });
    };
    let mut opts = StatusOptions::new();
    opts.include_untracked(true).recurse_untracked_dirs(true);
    let changed = repo.statuses(Some(&mut opts))?.len();
    let remote = repo
        .find_remote("origin")
        .ok()
        .and_then(|r| r.url().map(String::from));
    Ok(GitInfo {
        is_repo: true,
        branch: Some(current_branch(&repo)?),
        remote,
        changed,
    })
}

#[tauri::command]
pub fn git_init(state: State<'_, SharedState>) -> AppResult<()> {
    init_repo(&vault_root(&state)?)
}

#[tauri::command]
pub fn git_status(state: State<'_, SharedState>) -> AppResult<Vec<StatusEntry>> {
    status(&vault_root(&state)?)
}

#[tauri::command]
pub fn git_commit(state: State<'_, SharedState>, message: String) -> AppResult<String> {
    commit_all(&vault_root(&state)?, &message)
}

#[tauri::command]
pub fn git_commit_staged(state: State<'_, SharedState>, message: String) -> AppResult<String> {
    commit_index(&vault_root(&state)?, &message)
}

#[tauri::command]
pub fn git_stage(state: State<'_, SharedState>, paths: Vec<String>) -> AppResult<()> {
    stage(&vault_root(&state)?, &paths)
}

#[tauri::command]
pub fn git_unstage(state: State<'_, SharedState>, paths: Vec<String>) -> AppResult<()> {
    unstage(&vault_root(&state)?, &paths)
}

#[tauri::command]
pub fn git_current_branch(state: State<'_, SharedState>) -> AppResult<String> {
    current_branch(&open(&vault_root(&state)?)?)
}

#[tauri::command]
pub fn git_list_branches(state: State<'_, SharedState>) -> AppResult<Vec<String>> {
    list_branches(&vault_root(&state)?)
}

#[tauri::command]
pub fn git_create_branch(state: State<'_, SharedState>, name: String) -> AppResult<()> {
    create_branch(&vault_root(&state)?, &name)
}

#[tauri::command]
pub fn git_checkout(state: State<'_, SharedState>, name: String) -> AppResult<()> {
    checkout(&vault_root(&state)?, &name)
}

#[tauri::command]
pub fn git_log(state: State<'_, SharedState>, limit: Option<usize>) -> AppResult<Vec<CommitInfo>> {
    log(&vault_root(&state)?, limit.unwrap_or(50))
}

#[tauri::command]
pub fn git_diff(state: State<'_, SharedState>, path: Option<String>) -> AppResult<String> {
    let root = vault_root(&state)?;
    let repo = open(&root)?;
    let head_tree = repo.head().ok().and_then(|h| h.peel_to_tree().ok());
    let mut opts = DiffOptions::new();
    if let Some(p) = &path {
        opts.pathspec(p);
    }
    let diff = repo.diff_tree_to_workdir_with_index(head_tree.as_ref(), Some(&mut opts))?;
    let mut buf = String::new();
    diff.print(DiffFormat::Patch, |_delta, _hunk, line| {
        let origin = line.origin();
        if matches!(origin, '+' | '-' | ' ') {
            buf.push(origin);
        }
        buf.push_str(std::str::from_utf8(line.content()).unwrap_or(""));
        true
    })?;
    Ok(buf)
}

#[tauri::command]
pub fn git_set_remote(state: State<'_, SharedState>, url: String) -> AppResult<()> {
    let root = vault_root(&state)?;
    let repo = open(&root)?;
    if repo.find_remote("origin").is_ok() {
        repo.remote_set_url("origin", &url)?;
    } else {
        repo.remote("origin", &url)?;
    }
    Ok(())
}

#[tauri::command]
pub fn git_get_remote(state: State<'_, SharedState>) -> AppResult<Option<String>> {
    let root = vault_root(&state)?;
    let repo = open(&root)?;
    Ok(repo
        .find_remote("origin")
        .ok()
        .and_then(|r| r.url().map(String::from)))
}

/// Store a Personal Access Token in the OS keychain for a given host.
#[tauri::command]
pub fn git_set_token(host: String, token: String) -> AppResult<()> {
    keyring::Entry::new(KEYRING_SERVICE, &host)?.set_password(&token)?;
    Ok(())
}

#[tauri::command]
pub fn git_has_token(host: String) -> AppResult<bool> {
    Ok(keyring::Entry::new(KEYRING_SERVICE, &host)?
        .get_password()
        .is_ok())
}

#[tauri::command]
pub fn git_push(state: State<'_, SharedState>) -> AppResult<String> {
    let root = vault_root(&state)?;
    let repo = open(&root)?;
    let branch = current_branch(&repo)?;
    let mut remote = repo
        .find_remote("origin")
        .map_err(|_| AppError::msg("no 'origin' remote set"))?;
    let mut po = PushOptions::new();
    po.remote_callbacks(remote_callbacks());
    let refspec = format!("refs/heads/{branch}:refs/heads/{branch}");
    remote.push(&[refspec.as_str()], Some(&mut po))?;
    Ok(format!("pushed {branch} → origin"))
}

#[tauri::command]
pub fn git_pull(state: State<'_, SharedState>) -> AppResult<String> {
    let root = vault_root(&state)?;
    let repo = open(&root)?;
    let branch = current_branch(&repo)?;
    let mut remote = repo
        .find_remote("origin")
        .map_err(|_| AppError::msg("no 'origin' remote set"))?;

    let mut fo = FetchOptions::new();
    fo.remote_callbacks(remote_callbacks());
    remote.fetch(&[&branch], Some(&mut fo), None)?;

    let fetch_head = repo.find_reference("FETCH_HEAD")?;
    let fetch_commit = repo.reference_to_annotated_commit(&fetch_head)?;
    let (analysis, _) = repo.merge_analysis(&[&fetch_commit])?;

    if analysis.is_up_to_date() {
        return Ok("already up to date".to_string());
    }
    if analysis.is_fast_forward() {
        let refname = format!("refs/heads/{branch}");
        match repo.find_reference(&refname) {
            Ok(mut r) => {
                r.set_target(fetch_commit.id(), "pull: fast-forward")?;
            }
            Err(_) => {
                repo.reference(&refname, fetch_commit.id(), true, "pull: initial")?;
            }
        }
        repo.set_head(&refname)?;
        repo.checkout_head(Some(CheckoutBuilder::default().force()))?;
        return Ok(format!("fast-forwarded {branch}"));
    }
    Err(AppError::msg(
        "remote has diverged — merge or rebase manually to preserve your history",
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(root: &Path, rel: &str, content: &str) {
        let p = root.join(rel);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, content).unwrap();
    }

    #[test]
    fn init_commit_branch_log_flow() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();

        init_repo(root).unwrap();
        assert!(Repository::open(root).is_ok());

        write(root, "notes/a.md", "# A\n\nhello");
        let oid = commit_all(root, "first commit").unwrap();
        assert_eq!(oid.len(), 40);

        // Branch off, and confirm both branches exist.
        create_branch(root, "draft").unwrap();
        let mut branches = list_branches(root).unwrap();
        branches.sort();
        assert_eq!(branches, vec!["draft".to_string(), "main".to_string()]);

        // Log shows the commit.
        let history = log(root, 10).unwrap();
        assert_eq!(history.len(), 1);
        assert_eq!(history[0].summary, "first commit");

        // A new untracked file shows up in status.
        write(root, "notes/b.md", "# B");
        let st = status(root).unwrap();
        assert!(st.iter().any(|e| e.path.ends_with("b.md")));

        // Checkout the draft branch without error.
        checkout(root, "draft").unwrap();
        assert_eq!(current_branch(&open(root).unwrap()).unwrap(), "draft");
    }

    #[test]
    fn selective_staging_commits_only_staged_paths() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        init_repo(root).unwrap();

        // Seed a first commit so HEAD exists.
        write(root, "notes/a.md", "# A");
        commit_all(root, "seed").unwrap();

        // Two new files; stage only one.
        write(root, "notes/b.md", "# B");
        write(root, "notes/c.md", "# C");
        stage(root, &["notes/b.md".to_string()]).unwrap();

        let st = status(root).unwrap();
        assert!(st
            .iter()
            .any(|e| e.path.ends_with("b.md") && e.staged && e.status == "new"));
        assert!(st
            .iter()
            .any(|e| e.path.ends_with("c.md") && !e.staged));

        // Commit only what is staged: b is committed, c remains untracked.
        commit_index(root, "add b").unwrap();
        let after = status(root).unwrap();
        assert!(!after.iter().any(|e| e.path.ends_with("b.md")));
        assert!(after.iter().any(|e| e.path.ends_with("c.md") && !e.staged));

        // Stage then unstage c: it returns to the unstaged side.
        stage(root, &["notes/c.md".to_string()]).unwrap();
        assert!(status(root)
            .unwrap()
            .iter()
            .any(|e| e.path.ends_with("c.md") && e.staged));
        unstage(root, &["notes/c.md".to_string()]).unwrap();
        assert!(status(root)
            .unwrap()
            .iter()
            .any(|e| e.path.ends_with("c.md") && !e.staged));
    }

    #[test]
    fn extract_host_parses_urls() {
        assert_eq!(
            extract_host("https://github.com/u/r.git").as_deref(),
            Some("github.com")
        );
        assert_eq!(
            extract_host("git@gitlab.example.com:u/r.git").as_deref(),
            Some("gitlab.example.com")
        );
    }
}
