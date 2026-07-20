# LiquidNotes

![](./assets/screen.png)


Plain-text, **git-backed** notes for tech people. A *vault* is just a folder of
Markdown files. Optionally sync it with GitHub — or any self-hosted git remote —
with full branch/diff/merge control. No account, no server required.

> **Status: Phase 1 (foundations).** Notes CRUD, folders, Markdown editor,
> full-text search and the git sync core are implemented. Todos, reminders,
> events, calendar, Pomodoro and Ollama integration are planned (see Roadmap).

## Stack

- **[Tauri 2](https://tauri.app)** (Rust core) — one codebase for desktop now,
  mobile later. Small native bundles.
- **React + Vite + TypeScript + [shadcn/ui](https://ui.shadcn.com)** (Tailwind v4).
- **TipTap** WYSIWYG editor with a Markdown round-trip (`tiptap-markdown`), so
  notes stay plain `.md` on disk.
- **[git2](https://docs.rs/git2)** (libgit2) for all git operations.
- **SQLite FTS5** (`rusqlite`) for keyword full-text search — no vector DB.
  The index lives outside the vault and is rebuilt from the files; a filesystem
  watcher (`notify`) keeps it fresh as the knowledge base changes.
- Git tokens are stored in the **OS keychain** (`keyring`), never in the vault.

## Data model

A vault is a plain folder:

```
<vault>/
  notes/
    <folder>/<slug>.md     # folders are real subdirectories
  .noteapp/
    config.json            # vault id + name (committed)
```

Each note is a Markdown file with YAML frontmatter (`id, title, created, updated,
tags`). Because everything is plain text, `git diff` / branch / merge all work
naturally. The search index and app settings live in the OS app-data dir
(`~/Library/Application Support/com.noteapp.dev/`) and are never committed.

## Develop

```bash
pnpm install
pnpm tauri dev      # launches the desktop app with HMR
```

Other commands:

```bash
pnpm build                      # type-check + build the web frontend
pnpm tauri build                # produce installable desktop bundles
cd src-tauri && cargo test      # backend unit tests (vault, notes, search, git)
```

## Using it

1. **Create a vault** (or open an existing folder) from the welcome screen or the
   vault switcher.
2. Create folders and notes from the sidebar (`+`) or the command palette (`⌘K`).
3. Write in Markdown; edits autosave. Toggle Edit / Split / Preview.
4. Open **Source control** (`⌘J`) to `git init`, commit, branch, set a remote and
   push/pull.
   - For HTTPS remotes, add a Personal Access Token via *Set access token…*
     (stored in your keychain, keyed by host). SSH remotes use your ssh-agent.

### Shortcuts

| Key   | Action                       |
| ----- | ---------------------------- |
| `⌘K`  | Command palette / search     |
| `⌘N`  | New note                     |
| `⌘S`  | Save now                     |
| `⌘J`  | Toggle source-control panel  |

## Roadmap

- **Phase 2** — Todos + reminders + notifications
- **Phase 3** — Events + calendar view
- **Phase 4** — Pomodoro timer
- **Phase 5** — Local **Ollama** integration (write / summarize / assist; LLM-assisted
  search over the FTS index — still no vector DB)
- **Phase 6** — Mobile (iOS / Android) targets
