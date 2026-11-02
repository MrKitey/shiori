use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type, sqlx::Type)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "TEXT", rename_all = "snake_case")]
pub enum Status {
    Watching,
    Completed,
    WaitingNextSeason,
    Dropped,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Platform {
    pub id: i32,
    pub name: String,
    pub url: Option<String>,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInput {
    pub name: String,
    pub url: Option<String>,
    pub color: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub id: i32,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct VoiceActor {
    pub id: i32,
    pub last_name: String,
    pub first_name: String,
    pub image_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct VoiceActorInput {
    pub last_name: String,
    pub first_name: String,
    pub image_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Character {
    pub id: i32,
    pub name: String,
    pub image_path: Option<String>,
    pub voice_actor_id: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CharacterInput {
    pub name: String,
    pub image_path: Option<String>,
    pub voice_actor_id: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Anime {
    pub id: i32,
    pub title: String,
    pub title_ja: Option<String>,
    pub description: Option<String>,
    pub user_comment: Option<String>,
    pub rating: i32,
    /// File name inside the app images directory.
    pub image_path: Option<String>,
    pub seasons: i32,
    pub status: Status,
    pub created_at: String,
    pub updated_at: String,
    /// Local date-time `YYYY-MM-DDTHH:MM` of a reference episode.
    pub release_ref_at: Option<String>,
    pub release_ref_episode: Option<i32>,
    pub studio: Option<String>,
    pub author: Option<String>,
    pub platform_id: Option<i32>,
    /// Direct link to the anime on its platform.
    pub url: Option<String>,
    /// Rank in the favorites list, `None` when not a favorite.
    pub favorite_position: Option<i32>,
    #[sqlx(skip)]
    pub tags: Vec<Tag>,
    /// Missing in backups made before characters existed.
    #[sqlx(skip)]
    #[serde(default)]
    pub characters: Vec<Character>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AnimeInput {
    pub title: String,
    pub title_ja: Option<String>,
    pub description: Option<String>,
    pub user_comment: Option<String>,
    pub rating: i32,
    pub image_path: Option<String>,
    pub seasons: i32,
    pub status: Status,
    pub release_ref_at: Option<String>,
    pub release_ref_episode: Option<i32>,
    pub studio: Option<String>,
    pub author: Option<String>,
    pub platform_id: Option<i32>,
    /// Direct link to the anime on its platform.
    pub url: Option<String>,
    pub tag_ids: Vec<i32>,
    /// Saved in this order.
    pub characters: Vec<CharacterInput>,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum SortKey {
    #[default]
    CreatedAt,
    UpdatedAt,
    Title,
    Rating,
    NextRelease,
    /// Manual favorites order.
    Favorite,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum SortDir {
    Asc,
    #[default]
    Desc,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase", default)]
pub struct AnimeQuery {
    pub search: Option<String>,
    pub statuses: Vec<Status>,
    pub platform_id: Option<i32>,
    /// Animes must carry every listed tag.
    pub tag_ids: Vec<i32>,
    pub min_rating: Option<i32>,
    pub studio: Option<String>,
    /// Only favorites.
    pub favorites: bool,
    pub sort: SortKey,
    pub dir: SortDir,
    /// 1-based.
    pub page: i32,
    pub per_page: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Page<T> {
    pub items: Vec<T>,
    pub total: i32,
}

/// Whole-database snapshot used by JSON export/import.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Backup {
    pub version: i32,
    pub platforms: Vec<Platform>,
    pub tags: Vec<Tag>,
    /// Missing in backups made before voice actors existed.
    #[serde(default)]
    pub voice_actors: Vec<VoiceActor>,
    pub animes: Vec<Anime>,
    pub settings: Vec<(String, String)>,
}
