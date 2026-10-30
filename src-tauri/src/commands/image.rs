use std::path::{Path, PathBuf};

use image::imageops::FilterType;
use tauri::State;

use crate::db::AppState;
use crate::error::{to_cmd, Result};

/// Card size (fits inside, keeps aspect ratio) and square schedule thumbnail size.
const CARD: (u32, u32) = (480, 720);
const THUMB: u32 = 100;

pub fn thumb_name(name: &str) -> String {
    format!("{}_thumb.webp", name.trim_end_matches(".webp"))
}

fn is_bare_name(name: &str) -> bool {
    !name.contains(['/', '\\']) && !name.contains("..")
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

/// Deletes an image imported in the form but never saved on an anime.
#[tauri::command]
#[specta::specta]
pub async fn discard_image(state: State<'_, AppState>, name: String) -> std::result::Result<(), String> {
    let used: Option<(i32,)> = sqlx::query_as("SELECT id FROM animes WHERE image_path = ?")
        .bind(&name)
        .fetch_optional(&state.pool)
        .await
        .map_err(|e| e.to_string())?;
    if used.is_none() {
        remove_image(&state.images_dir, &name);
    }
    Ok(())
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
