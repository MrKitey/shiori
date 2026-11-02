use sqlx::SqlitePool;
use tauri::State;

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

async fn export(pool: &SqlitePool, dest: &str) -> Result<()> {
    let json = serde_json::to_vec_pretty(&snapshot(pool).await?)?;
    std::fs::write(dest, json)?;
    Ok(())
}

async fn import(pool: &SqlitePool, src: &str) -> Result<()> {
    let b: Backup = serde_json::from_slice(&std::fs::read(src)?)?;
    restore(pool, b).await
}

#[tauri::command]
#[specta::specta]
pub async fn export_data(state: State<'_, AppState>, dest_path: String) -> std::result::Result<(), String> {
    to_cmd(export(&state.pool, &dest_path).await)
}

/// Images are not part of the backup: restored animes keep their image file names.
#[tauri::command]
#[specta::specta]
pub async fn import_data(state: State<'_, AppState>, src_path: String) -> std::result::Result<(), String> {
    to_cmd(import(&state.pool, &src_path).await)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use crate::models::{AnimeInput, CharacterInput, PlatformInput, Status, VoiceActorInput};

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
