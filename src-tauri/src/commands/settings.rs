use std::collections::HashMap;

use sqlx::SqlitePool;
use tauri::State;

use crate::db::AppState;
use crate::error::{to_cmd, Result};

pub async fn all(pool: &SqlitePool) -> Result<HashMap<String, String>> {
    let rows: Vec<(String, String)> = sqlx::query_as("SELECT key, value FROM settings")
        .fetch_all(pool)
        .await?;
    Ok(rows.into_iter().collect())
}

pub async fn set(pool: &SqlitePool, key: &str, value: &str) -> Result<()> {
    sqlx::query(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )
    .bind(key)
    .bind(value)
    .execute(pool)
    .await?;
    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn get_settings(state: State<'_, AppState>) -> std::result::Result<HashMap<String, String>, String> {
    to_cmd(all(&state.pool).await)
}

#[tauri::command]
#[specta::specta]
pub async fn set_setting(state: State<'_, AppState>, key: String, value: String) -> std::result::Result<(), String> {
    to_cmd(set(&state.pool, &key, &value).await)
}
