use sqlx::SqlitePool;
use tauri::State;

use crate::db::{clean, AppState};
use crate::error::{invalid, to_cmd, Error, Result};
use crate::models::{Platform, PlatformInput};

fn validate(input: PlatformInput) -> Result<PlatformInput> {
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(invalid("name is required"));
    }
    let c = input.color.trim();
    let valid_color = c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|ch| ch.is_ascii_hexdigit());
    if !valid_color {
        return Err(invalid("color must be #rrggbb"));
    }
    Ok(PlatformInput {
        name,
        url: clean(input.url),
        color: c.to_lowercase(),
    })
}

pub async fn list(pool: &SqlitePool) -> Result<Vec<Platform>> {
    Ok(
        sqlx::query_as("SELECT id, name, url, color FROM platforms ORDER BY name COLLATE NOCASE")
            .fetch_all(pool)
            .await?,
    )
}

pub async fn create(pool: &SqlitePool, input: PlatformInput) -> Result<Platform> {
    let p = validate(input)?;
    Ok(
        sqlx::query_as("INSERT INTO platforms (name, url, color) VALUES (?, ?, ?) RETURNING id, name, url, color")
            .bind(p.name)
            .bind(p.url)
            .bind(p.color)
            .fetch_one(pool)
            .await?,
    )
}

pub async fn update(pool: &SqlitePool, id: i32, input: PlatformInput) -> Result<Platform> {
    let p = validate(input)?;
    sqlx::query_as("UPDATE platforms SET name = ?, url = ?, color = ? WHERE id = ? RETURNING id, name, url, color")
        .bind(p.name)
        .bind(p.url)
        .bind(p.color)
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(Error::NotFound)
}

pub async fn delete(pool: &SqlitePool, id: i32) -> Result<()> {
    sqlx::query("DELETE FROM platforms WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn list_platforms(state: State<'_, AppState>) -> std::result::Result<Vec<Platform>, String> {
    to_cmd(list(&state.pool).await)
}

#[tauri::command]
#[specta::specta]
pub async fn create_platform(
    state: State<'_, AppState>,
    input: PlatformInput,
) -> std::result::Result<Platform, String> {
    to_cmd(create(&state.pool, input).await)
}

#[tauri::command]
#[specta::specta]
pub async fn update_platform(
    state: State<'_, AppState>,
    id: i32,
    input: PlatformInput,
) -> std::result::Result<Platform, String> {
    to_cmd(update(&state.pool, id, input).await)
}

#[tauri::command]
#[specta::specta]
pub async fn delete_platform(state: State<'_, AppState>, id: i32) -> std::result::Result<(), String> {
    to_cmd(delete(&state.pool, id).await)
}
