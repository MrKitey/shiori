use sqlx::SqlitePool;
use tauri::State;

use crate::db::AppState;
use crate::error::{invalid, to_cmd, Error, Result};
use crate::models::Tag;

fn validate(name: &str) -> Result<String> {
    let name = name.trim();
    if name.is_empty() {
        return Err(invalid("name is required"));
    }
    Ok(name.to_string())
}

pub async fn list(pool: &SqlitePool) -> Result<Vec<Tag>> {
    Ok(sqlx::query_as("SELECT id, name FROM tags ORDER BY name COLLATE NOCASE")
        .fetch_all(pool)
        .await?)
}

/// Returns the existing tag when the name is already taken (case-insensitive),
/// so the form can create tags on the fly without duplicates.
pub async fn create(pool: &SqlitePool, name: &str) -> Result<Tag> {
    let name = validate(name)?;
    sqlx::query("INSERT INTO tags (name) VALUES (?) ON CONFLICT (name) DO NOTHING")
        .bind(&name)
        .execute(pool)
        .await?;
    Ok(sqlx::query_as("SELECT id, name FROM tags WHERE name = ?")
        .bind(&name)
        .fetch_one(pool)
        .await?)
}

pub async fn rename(pool: &SqlitePool, id: i32, name: &str) -> Result<Tag> {
    let name = validate(name)?;
    sqlx::query_as("UPDATE tags SET name = ? WHERE id = ? RETURNING id, name")
        .bind(name)
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(Error::NotFound)
}

pub async fn delete(pool: &SqlitePool, id: i32) -> Result<()> {
    sqlx::query("DELETE FROM tags WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn list_tags(state: State<'_, AppState>) -> std::result::Result<Vec<Tag>, String> {
    to_cmd(list(&state.pool).await)
}

#[tauri::command]
#[specta::specta]
pub async fn create_tag(state: State<'_, AppState>, name: String) -> std::result::Result<Tag, String> {
    to_cmd(create(&state.pool, &name).await)
}

#[tauri::command]
#[specta::specta]
pub async fn rename_tag(state: State<'_, AppState>, id: i32, name: String) -> std::result::Result<Tag, String> {
    to_cmd(rename(&state.pool, id, &name).await)
}

#[tauri::command]
#[specta::specta]
pub async fn delete_tag(state: State<'_, AppState>, id: i32) -> std::result::Result<(), String> {
    to_cmd(delete(&state.pool, id).await)
}
