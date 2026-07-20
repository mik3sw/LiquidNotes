mod boards;
mod error;
mod events;
mod git;
mod model;
mod notes;
mod search;
mod settings;
mod state;
mod vault;
mod watcher;

use state::VaultState;
use std::sync::Mutex;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .manage(Mutex::new(VaultState::default()))
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // vault
            vault::create_vault,
            vault::open_vault,
            vault::list_vaults,
            vault::open_last_vault,
            vault::get_open_vault,
            vault::vault_tree,
            // notes
            notes::read_note,
            notes::write_note,
            notes::create_note,
            notes::rename_note,
            notes::move_note,
            notes::move_folder,
            notes::delete_note,
            notes::create_folder,
            notes::delete_folder,
            // search
            search::search_notes,
            search::reindex_vault,
            // git
            git::git_info,
            git::git_init,
            git::git_status,
            git::git_commit,
            git::git_commit_staged,
            git::git_stage,
            git::git_unstage,
            git::git_current_branch,
            git::git_list_branches,
            git::git_create_branch,
            git::git_checkout,
            git::git_branch_switch,
            git::git_merge,
            git::git_discard_all,
            git::git_discard_paths,
            git::git_revert,
            git::git_log,
            git::git_diff,
            git::git_set_remote,
            git::git_get_remote,
            git::git_set_token,
            git::git_has_token,
            git::git_push,
            git::git_pull,
            // boards / tasks
            boards::boards_load,
            boards::board_create,
            boards::board_rename,
            boards::board_delete,
            boards::column_add,
            boards::column_rename,
            boards::column_delete,
            boards::column_reorder,
            boards::task_create,
            boards::task_update,
            boards::task_move,
            boards::task_delete,
            // calendar / events
            events::events_load,
            events::event_create,
            events::event_update,
            events::event_delete,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
