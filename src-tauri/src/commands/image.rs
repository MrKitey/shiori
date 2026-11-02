use std::path::{Path, PathBuf};

use image::imageops::FilterType;
use sqlx::SqlitePool;
use tauri::State;

use crate::db::AppState;
use crate::error::{invalid, to_cmd, Result};

/// Card size (fits inside, keeps aspect ratio) and square schedule thumbnail size.
const CARD: (u32, u32) = (480, 720);
const THUMB: u32 = 100;

pub fn thumb_name(name: &str) -> String {
    format!("{}_thumb.webp", name.trim_end_matches(".webp"))
}

pub fn is_bare_name(name: &str) -> bool {
    !name.contains(['/', '\\']) && !name.contains("..")
}

/// Only bare file names produced by import_image are allowed.
pub fn check_image(name: &Option<String>) -> Result<()> {
    match name {
        Some(n) if !is_bare_name(n) => Err(invalid("invalid image path")),
        _ => Ok(()),
    }
}

async fn is_used(pool: &SqlitePool, name: &str) -> Result<bool> {
    let (n,): (i32,) = sqlx::query_as(
        "SELECT (SELECT COUNT(*) FROM animes WHERE image_path = ?1) \
         + (SELECT COUNT(*) FROM characters WHERE image_path = ?1) \
         + (SELECT COUNT(*) FROM voice_actors WHERE image_path = ?1)",
    )
    .bind(name)
    .fetch_one(pool)
    .await?;
    Ok(n > 0)
}

/// Deletes the files no anime, character or voice actor references anymore.
pub async fn remove_unused(state: &AppState, names: Vec<String>) -> std::result::Result<(), String> {
    for name in names {
        if !to_cmd(is_used(&state.pool, &name).await)? {
            remove_image(&state.images_dir, &name);
        }
    }
    Ok(())
}

/// Copies `src` into the images directory as `<uuid>.webp` + `<uuid>_thumb.webp`.
pub fn import(images_dir: &Path, src: &Path) -> Result<String> {
    let img = image::open(src)?;
    std::fs::create_dir_all(images_dir)?;
    let name = format!("{}.webp", uuid::Uuid::new_v4());
    img.resize(CARD.0, CARD.1, FilterType::Lanczos3)
        .to_rgba8()
        .save(images_dir.join(&name))?;
    img.resize_to_fill(THUMB, THUMB, FilterType::Lanczos3)
        .to_rgba8()
        .save(images_dir.join(thumb_name(&name)))?;
    Ok(name)
}

/// Best effort: a missing file is not an error.
pub fn remove_image(images_dir: &Path, name: &str) {
    if !is_bare_name(name) {
        return;
    }
    let _ = std::fs::remove_file(images_dir.join(name));
    let _ = std::fs::remove_file(images_dir.join(thumb_name(name)));
}

#[tauri::command]
#[specta::specta]
pub async fn import_image(state: State<'_, AppState>, src_path: String) -> std::result::Result<String, String> {
    let dir = state.images_dir.clone();
    tauri::async_runtime::spawn_blocking(move || to_cmd(import(&dir, &PathBuf::from(src_path))))
        .await
        .map_err(|e| e.to_string())?
}

/// Deletes an image imported in a form but never saved.
#[tauri::command]
#[specta::specta]
pub async fn discard_image(state: State<'_, AppState>, name: String) -> std::result::Result<(), String> {
    remove_unused(&state, vec![name]).await
}

#[tauri::command]
#[specta::specta]
pub fn images_dir(state: State<'_, AppState>) -> String {
    state.images_dir.to_string_lossy().into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn import_resizes_and_remove_cleans_up() {
        let dir = std::env::temp_dir().join(format!("shiori-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let src = dir.join("src.png");
        image::RgbImage::new(1000, 500).save(&src).unwrap();

        let out = dir.join("images");
        let name = import(&out, &src).unwrap();
        let card = image::open(out.join(&name)).unwrap();
        assert_eq!((card.width(), card.height()), (480, 240));
        let thumb = image::open(out.join(thumb_name(&name))).unwrap();
        assert_eq!((thumb.width(), thumb.height()), (100, 100));

        remove_image(&out, "../src.png");
        assert!(src.exists());
        remove_image(&out, &name);
        assert!(!out.join(&name).exists());
        assert!(!out.join(thumb_name(&name)).exists());
        std::fs::remove_dir_all(dir).unwrap();
    }
}
