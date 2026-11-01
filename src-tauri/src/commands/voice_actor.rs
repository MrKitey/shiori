use sqlx::SqlitePool;
use tauri::State;

use crate::commands::image::{check_image, remove_unused};
use crate::db::{clean, AppState};
use crate::error::{invalid, to_cmd, Error, Result};
use crate::models::{VoiceActor, VoiceActorInput};

const COLUMNS: &str = "id, last_name, first_name, image_path";

fn validate(input: VoiceActorInput) -> Result<VoiceActorInput> {
    let last_name = input.last_name.trim().to_string();
    let first_name = input.first_name.trim().to_string();
    if last_name.is_empty() || first_name.is_empty() {
        return Err(invalid("last name and first name are required"));
    }
    check_image(&input.image_path)?;
    Ok(VoiceActorInput {
        last_name,
        first_name,
        image_path: clean(input.image_path),
    })
}

pub async fn list(pool: &SqlitePool) -> Result<Vec<VoiceActor>> {
    Ok(sqlx::query_as(&format!(
        "SELECT {COLUMNS} FROM voice_actors ORDER BY last_name COLLATE NOCASE, first_name COLLATE NOCASE"
    ))
    .fetch_all(pool)
    .await?)
}

pub async fn create(pool: &SqlitePool, input: VoiceActorInput) -> Result<VoiceActor> {
    let v = validate(input)?;
    Ok(sqlx::query_as(&format!(
        "INSERT INTO voice_actors (last_name, first_name, image_path) VALUES (?, ?, ?) RETURNING {COLUMNS}"
    ))
    .bind(v.last_name)
    .bind(v.first_name)
    .bind(v.image_path)
    .fetch_one(pool)
    .await?)
}

/// Returns the updated voice actor and the image file it no longer uses, if any.
pub async fn update(pool: &SqlitePool, id: i32, input: VoiceActorInput) -> Result<(VoiceActor, Option<String>)> {
    let v = validate(input)?;
    let (old,): (Option<String>,) = sqlx::query_as("SELECT image_path FROM voice_actors WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(Error::NotFound)?;
    let new: VoiceActor = sqlx::query_as(&format!(
        "UPDATE voice_actors SET last_name = ?, first_name = ?, image_path = ? WHERE id = ? RETURNING {COLUMNS}"
    ))
    .bind(v.last_name)
    .bind(v.first_name)
    .bind(v.image_path)
    .bind(id)
    .fetch_one(pool)
    .await?;
    let stale = old.filter(|p| new.image_path.as_ref() != Some(p));
    Ok((new, stale))
}

/// Characters keep existing without a voice actor. Returns the image file it used, if any.
pub async fn delete(pool: &SqlitePool, id: i32) -> Result<Option<String>> {
    let img: Option<(Option<String>,)> = sqlx::query_as("DELETE FROM voice_actors WHERE id = ? RETURNING image_path")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    Ok(img.and_then(|(p,)| p))
}

#[tauri::command]
#[specta::specta]
pub async fn list_voice_actors(state: State<'_, AppState>) -> std::result::Result<Vec<VoiceActor>, String> {
    to_cmd(list(&state.pool).await)
}

#[tauri::command]
#[specta::specta]
pub async fn create_voice_actor(
    state: State<'_, AppState>,
    input: VoiceActorInput,
) -> std::result::Result<VoiceActor, String> {
    to_cmd(create(&state.pool, input).await)
}

#[tauri::command]
#[specta::specta]
pub async fn update_voice_actor(
    state: State<'_, AppState>,
    id: i32,
    input: VoiceActorInput,
) -> std::result::Result<VoiceActor, String> {
    let (v, stale) = to_cmd(update(&state.pool, id, input).await)?;
    remove_unused(&state, stale.into_iter().collect()).await?;
    Ok(v)
}

#[tauri::command]
#[specta::specta]
pub async fn delete_voice_actor(state: State<'_, AppState>, id: i32) -> std::result::Result<(), String> {
    let img = to_cmd(delete(&state.pool, id).await)?;
    remove_unused(&state, img.into_iter().collect()).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::anime;
    use crate::db;
    use crate::models::{AnimeInput, CharacterInput, Status};

    fn va(last: &str, first: &str) -> VoiceActorInput {
        VoiceActorInput {
            last_name: last.into(),
            first_name: first.into(),
            image_path: None,
        }
    }

    #[tokio::test]
    async fn crud_and_characters_survive_deletion() {
        let pool = db::memory().await;
        assert!(create(&pool, va(" ", "Atsumi")).await.is_err());
        let v = create(&pool, va(" Tanezaki ", "Atsumi")).await.unwrap();
        assert_eq!(v.last_name, "Tanezaki");

        let mut i = AnimeInput {
            title: "Frieren".into(),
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
            characters: vec![
                CharacterInput {
                    name: " Frieren ".into(),
                    image_path: Some("f.webp".into()),
                    voice_actor_id: Some(v.id),
                },
                CharacterInput {
                    name: "Fern".into(),
                    image_path: None,
                    voice_actor_id: None,
                },
            ],
        };
        let a = anime::create(&pool, i.clone()).await.unwrap();
        let names: Vec<_> = a.characters.iter().map(|c| c.name.as_str()).collect();
        assert_eq!(names, ["Frieren", "Fern"]);
        assert_eq!(a.characters[0].voice_actor_id, Some(v.id));

        delete(&pool, v.id).await.unwrap();
        assert!(list(&pool).await.unwrap().is_empty());
        let a = anime::get(&pool, a.id).await.unwrap();
        assert_eq!(a.characters.len(), 2);
        assert_eq!(a.characters[0].voice_actor_id, None);

        i.characters.remove(0);
        let (_, stale) = anime::update(&pool, a.id, i).await.unwrap();
        assert_eq!(stale, vec!["f.webp"]);
    }
}
