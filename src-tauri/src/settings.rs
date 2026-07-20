use crate::error::AppResult;
use crate::model::VaultInfo;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// App-level settings persisted in the OS app-data directory (NOT inside any
/// vault, so it is never committed to git). Tracks known vaults and, later,
/// the Ollama/LLM configuration.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AppSettings {
    #[serde(default)]
    pub vaults: Vec<VaultInfo>,
    #[serde(default)]
    pub last_opened: Option<String>,
}

fn settings_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("settings.json")
}

pub fn load(app_data_dir: &Path) -> AppResult<AppSettings> {
    let path = settings_path(app_data_dir);
    if !path.exists() {
        return Ok(AppSettings::default());
    }
    let raw = std::fs::read_to_string(&path)?;
    Ok(serde_json::from_str(&raw).unwrap_or_default())
}

pub fn save(app_data_dir: &Path, settings: &AppSettings) -> AppResult<()> {
    std::fs::create_dir_all(app_data_dir)?;
    let raw = serde_json::to_string_pretty(settings)?;
    std::fs::write(settings_path(app_data_dir), raw)?;
    Ok(())
}

/// Record (or update) a vault in the known-vaults list and mark it last opened.
pub fn remember_vault(app_data_dir: &Path, vault: &VaultInfo) -> AppResult<()> {
    let mut settings = load(app_data_dir)?;
    if let Some(existing) = settings.vaults.iter_mut().find(|v| v.id == vault.id) {
        *existing = vault.clone();
    } else {
        settings.vaults.push(vault.clone());
    }
    settings.last_opened = Some(vault.id.clone());
    save(app_data_dir, &settings)
}

/// Absolute path of the SQLite full-text index for a given vault id.
pub fn index_path(app_data_dir: &Path, vault_id: &str) -> PathBuf {
    app_data_dir.join(format!("index-{vault_id}.sqlite"))
}
