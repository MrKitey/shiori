use std::collections::HashSet;
use std::fs::File;
use std::io::{Read, Write};
use std::path::Path;

use sqlx::SqlitePool;
use tauri::State;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::commands::image::{is_bare_name, thumb_name};
use crate::commands::{anime, platform, settings, tag, voice_actor};
use crate::db::AppState;
use crate::error::{invalid, to_cmd, Result};
use crate::models::Backup;

const VERSION: i32 = 1;

pub async fn snapshot(pool: &SqlitePool) -> Result<Backup> {
    let mut settings: Vec<(String, String)> = settings::all(pool).await?.into_iter().collect();
    settings.sort();
    Ok(Backup {
        version: VERSION,
        platforms: platform::list(pool).await?,
        tags: tag::list(pool).await?,
        voice_actors: voice_actor::list(pool).await?,
        animes: anime::all(pool).await?,
        settings,
    })
}

/// Replaces the whole database content with `b`, atomically. Ids are kept so links stay valid.
pub async fn restore(pool: &SqlitePool, b: Backup) -> Result<()> {
    if b.version != VERSION {
        return Err(invalid(format!("unsupported backup version {}", b.version)));
    }
    let mut tx = pool.begin().await?;
    for table in [
        "anime_tags",
        "characters",
        "animes",
        "voice_actors",
        "tags",
        "platforms",
        "settings",
    ] {
        sqlx::query(&format!("DELETE FROM {table}")).execute(&mut *tx).await?;
    }
    for p in b.platforms {
        sqlx::query("INSERT INTO platforms (id, name, url, color) VALUES (?, ?, ?, ?)")
            .bind(p.id)
            .bind(p.name)
            .bind(p.url)
            .bind(p.color)
            .execute(&mut *tx)
            .await?;
    }
    for t in b.tags {
        sqlx::query("INSERT INTO tags (id, name) VALUES (?, ?)")
            .bind(t.id)
            .bind(t.name)
            .execute(&mut *tx)
            .await?;
    }
    for v in b.voice_actors {
        sqlx::query("INSERT INTO voice_actors (id, last_name, first_name, image_path) VALUES (?, ?, ?, ?)")
            .bind(v.id)
            .bind(v.last_name)
            .bind(v.first_name)
            .bind(v.image_path)
            .execute(&mut *tx)
            .await?;
    }
    for a in b.animes {
        sqlx::query(
            "INSERT INTO animes (id, title, title_ja, description, user_comment, rating, image_path, seasons, status, \
             created_at, updated_at, release_ref_at, release_ref_episode, studio, author, platform_id, url, favorite_position) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(a.id)
        .bind(a.title)
        .bind(a.title_ja)
        .bind(a.description)
        .bind(a.user_comment)
        .bind(a.rating)
        .bind(a.image_path)
        .bind(a.seasons)
        .bind(a.status)
        .bind(a.created_at)
        .bind(a.updated_at)
        .bind(a.release_ref_at)
        .bind(a.release_ref_episode)
        .bind(a.studio)
        .bind(a.author)
        .bind(a.platform_id)
        .bind(a.url)
        .bind(a.favorite_position)
        .execute(&mut *tx)
        .await?;
        for (position, c) in a.characters.into_iter().enumerate() {
            sqlx::query(
                "INSERT INTO characters (id, anime_id, position, name, image_path, voice_actor_id) \
                 VALUES (?, ?, ?, ?, ?, ?)",
            )
            .bind(c.id)
            .bind(a.id)
            .bind(position as i32)
            .bind(c.name)
            .bind(c.image_path)
            .bind(c.voice_actor_id)
            .execute(&mut *tx)
            .await?;
        }
        for t in a.tags {
            sqlx::query("INSERT INTO anime_tags (anime_id, tag_id) VALUES (?, ?)")
                .bind(a.id)
                .bind(t.id)
                .execute(&mut *tx)
                .await?;
        }
    }
    for (k, v) in b.settings {
        sqlx::query("INSERT INTO settings (key, value) VALUES (?, ?)")
            .bind(k)
            .bind(v)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(())
}

const DATA: &str = "data.json";
const IMAGES: &str = "images/";
/// Images are at most a few MB: anything bigger is not ours.
const MAX_IMAGE_BYTES: u64 = 50 * 1024 * 1024;

/// Every image file the backup references, thumbnails included.
fn image_files(b: &Backup) -> Result<HashSet<String>> {
    let names = b
        .animes
        .iter()
        .flat_map(|a| {
            a.image_path
                .iter()
                .chain(a.characters.iter().filter_map(|c| c.image_path.as_ref()))
        })
        .chain(b.voice_actors.iter().filter_map(|v| v.image_path.as_ref()));
    let mut files = HashSet::new();
    for name in names {
        if !is_bare_name(name) {
            return Err(invalid(format!("invalid image name {name}")));
        }
        files.insert(name.clone());
        files.insert(thumb_name(name));
    }
    Ok(files)
}

/// Zip with `data.json` and the image files it references.
async fn export(pool: &SqlitePool, images_dir: &Path, dest: &str) -> Result<()> {
    let b = snapshot(pool).await?;
    let mut zip = ZipWriter::new(File::create(dest)?);
    zip.start_file(DATA, SimpleFileOptions::default())?;
    zip.write_all(&serde_json::to_vec_pretty(&b)?)?;
    // WebP is already compressed.
    let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
    let mut files: Vec<_> = image_files(&b)?.into_iter().collect();
    files.sort();
    for name in files {
        let Ok(mut f) = File::open(images_dir.join(&name)) else {
            continue; // a missing file must not block the backup
        };
        zip.start_file(format!("{IMAGES}{name}"), stored)?;
        std::io::copy(&mut f, &mut zip)?;
    }
    zip.finish()?;
    Ok(())
}

/// Replaces the database with the zip content, then deletes the images it no longer uses.
async fn import(pool: &SqlitePool, images_dir: &Path, src: &str) -> Result<()> {
    let mut zip = ZipArchive::new(File::open(src)?)?;
    let mut json = Vec::new();
    zip.by_name(DATA)?.read_to_end(&mut json)?;
    let b: Backup = serde_json::from_slice(&json)?;
    let keep = image_files(&b)?;

    // Images first, so the restored rows never point to missing files.
    std::fs::create_dir_all(images_dir)?;
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i)?;
        let Some(name) = entry.name()?.strip_prefix(IMAGES).map(str::to_string) else {
            continue;
        };
        // Only files the data references: no path tricks, no extras.
        if !keep.contains(&name) {
            continue;
        }
        if entry.size() > MAX_IMAGE_BYTES {
            return Err(invalid(format!("image too large {name}")));
        }
        let mut out = File::create(images_dir.join(&name))?;
        std::io::copy(&mut (&mut entry).take(MAX_IMAGE_BYTES), &mut out)?;
    }

    restore(pool, b).await?;

    for f in std::fs::read_dir(images_dir)?.flatten() {
        let name = f.file_name().to_string_lossy().into_owned();
        if f.path().is_file() && !keep.contains(&name) {
            let _ = std::fs::remove_file(f.path());
        }
    }
    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn export_data(state: State<'_, AppState>, dest_path: String) -> std::result::Result<(), String> {
    to_cmd(export(&state.pool, &state.images_dir, &dest_path).await)
}

#[tauri::command]
#[specta::specta]
pub async fn import_data(state: State<'_, AppState>, src_path: String) -> std::result::Result<(), String> {
    to_cmd(import(&state.pool, &state.images_dir, &src_path).await)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use crate::models::{AnimeInput, CharacterInput, PlatformInput, Status, VoiceActorInput};

    #[tokio::test]
    async fn zip_roundtrip_restores_images_and_drops_orphans() {
        let dir = std::env::temp_dir().join(format!("shiori-backup-{}", uuid::Uuid::new_v4()));
        let (src_images, dst_images) = (dir.join("src"), dir.join("dst"));
        std::fs::create_dir_all(&src_images).unwrap();
        std::fs::create_dir_all(&dst_images).unwrap();
        for f in ["v.webp", "v_thumb.webp", "unused.webp"] {
            std::fs::write(src_images.join(f), f).unwrap();
        }
        std::fs::write(dst_images.join("old.webp"), "old").unwrap();

        let pool = db::memory().await;
        voice_actor::create(
            &pool,
            VoiceActorInput {
                last_name: "L".into(),
                first_name: "F".into(),
                image_path: Some("v.webp".into()),
            },
        )
        .await
        .unwrap();
        let zip_path = dir.join("b.zip");
        let zip_str = zip_path.to_str().unwrap();
        export(&pool, &src_images, zip_str).await.unwrap();

        let other = db::memory().await;
        import(&other, &dst_images, zip_str).await.unwrap();
        assert_eq!(std::fs::read_to_string(dst_images.join("v.webp")).unwrap(), "v.webp");
        assert!(dst_images.join("v_thumb.webp").exists());
        assert!(!dst_images.join("unused.webp").exists());
        assert!(!dst_images.join("old.webp").exists());
        assert_eq!(voice_actor::list(&other).await.unwrap().len(), 1);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[tokio::test]
    async fn rejects_image_names_with_paths() {
        let pool = db::memory().await;
        let mut b = snapshot(&pool).await.unwrap();
        b.voice_actors.push(crate::models::VoiceActor {
            id: 1,
            last_name: "L".into(),
            first_name: "F".into(),
            image_path: Some("../evil.webp".into()),
        });
        assert!(image_files(&b).is_err());
    }

    #[tokio::test]
    async fn snapshot_keeps_more_than_one_page_of_animes() {
        let pool = db::memory().await;
        for i in 0..101 {
            let a = AnimeInput {
                title: format!("A{i}"),
                title_ja: None,
                description: None,
                user_comment: None,
                rating: 3,
                image_path: None,
                seasons: 1,
                status: Status::Watching,
                release_ref_at: None,
                release_ref_episode: None,
                studio: None,
                author: None,
                platform_id: None,
                url: None,
                tag_ids: vec![],
                characters: vec![],
            };
            anime::create(&pool, a).await.unwrap();
        }
        assert_eq!(snapshot(&pool).await.unwrap().animes.len(), 101);
    }

    #[tokio::test]
    async fn export_then_import_roundtrips() {
        let pool = db::memory().await;
        let p = platform::create(
            &pool,
            PlatformInput {
                name: "P".into(),
                url: Some("https://p.tv".into()),
                color: "#123456".into(),
            },
        )
        .await
        .unwrap();
        let t = tag::create(&pool, "t").await.unwrap();
        let v = voice_actor::create(
            &pool,
            VoiceActorInput {
                last_name: "L".into(),
                first_name: "F".into(),
                image_path: Some("v.webp".into()),
            },
        )
        .await
        .unwrap();
        anime::create(
            &pool,
            AnimeInput {
                title: "A".into(),
                title_ja: Some("エー".into()),
                description: None,
                user_comment: None,
                rating: 4,
                image_path: None,
                seasons: 2,
                status: Status::Completed,
                release_ref_at: Some("2025-01-06T20:30".into()),
                release_ref_episode: Some(3),
                studio: Some("S".into()),
                author: Some("Au".into()),
                platform_id: Some(p.id),
                url: Some("https://p.tv/a".into()),
                tag_ids: vec![t.id],
                characters: vec![CharacterInput {
                    name: "C".into(),
                    image_path: None,
                    voice_actor_id: Some(v.id),
                }],
            },
        )
        .await
        .unwrap();
        settings::set(&pool, "language", "en").await.unwrap();

        let json = serde_json::to_string(&snapshot(&pool).await.unwrap()).unwrap();
        let other = db::memory().await;
        tag::create(&other, "to be wiped").await.unwrap();
        restore(&other, serde_json::from_str(&json).unwrap()).await.unwrap();
        let again = serde_json::to_string(&snapshot(&other).await.unwrap()).unwrap();
        assert_eq!(json, again);
    }
}
