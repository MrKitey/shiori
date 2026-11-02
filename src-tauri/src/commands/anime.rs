use std::collections::HashMap;

use sqlx::{QueryBuilder, Sqlite, SqlitePool};
use tauri::State;

use crate::commands::image::{check_image, remove_unused};
use crate::db::{clean, AppState};
use crate::error::{invalid, to_cmd, Error, Result};
use crate::models::{Anime, AnimeInput, AnimeQuery, Character, CharacterInput, Page, SortDir, SortKey, Tag};

const COLUMNS: &str = "id, title, title_ja, description, user_comment, rating, image_path, seasons, status, \
     created_at, updated_at, release_ref_at, release_ref_episode, studio, author, platform_id, url, favorite_position";

/// Julian day of the next (or current-day) occurrence of the reference episode, in local time.
const NEXT_RELEASE: &str = "(julianday(release_ref_at) + 7 * (CASE \
     WHEN julianday('now', 'localtime') <= julianday(release_ref_at) THEN 0 \
     ELSE CAST((julianday('now', 'localtime') - julianday(release_ref_at)) / 7 AS INTEGER) \
       + (CAST((julianday('now', 'localtime') - julianday(release_ref_at)) / 7 AS INTEGER) * 7 \
          < julianday('now', 'localtime') - julianday(release_ref_at)) END))";

/// Accepts `YYYY-MM-DDTHH:MM`.
fn is_local_datetime(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 16
        && b.iter().enumerate().all(|(i, c)| match i {
            4 | 7 => *c == b'-',
            10 => *c == b'T',
            13 => *c == b':',
            _ => c.is_ascii_digit(),
        })
}

fn validate(mut a: AnimeInput) -> Result<AnimeInput> {
    a.title = a.title.trim().to_string();
    if a.title.is_empty() {
        return Err(invalid("title is required"));
    }
    if !(1..=5).contains(&a.rating) {
        return Err(invalid("rating must be between 1 and 5"));
    }
    if a.seasons < 1 {
        return Err(invalid("seasons must be at least 1"));
    }
    if a.release_ref_episode.is_some_and(|e| e < 0) {
        return Err(invalid("episode must be positive"));
    }
    a.release_ref_at = clean(a.release_ref_at);
    if a.release_ref_at.as_deref().is_some_and(|s| !is_local_datetime(s)) {
        return Err(invalid("release date must be YYYY-MM-DDTHH:MM"));
    }
    check_image(&a.image_path)?;
    for c in &mut a.characters {
        c.name = c.name.trim().to_string();
        if c.name.is_empty() {
            return Err(invalid("character name is required"));
        }
        check_image(&c.image_path)?;
        c.image_path = clean(c.image_path.take());
    }
    a.title_ja = clean(a.title_ja);
    a.description = clean(a.description);
    a.user_comment = clean(a.user_comment);
    a.studio = clean(a.studio);
    a.author = clean(a.author);
    a.url = clean(a.url);
    a.image_path = clean(a.image_path);
    a.tag_ids.sort_unstable();
    a.tag_ids.dedup();
    Ok(a)
}

#[derive(sqlx::FromRow)]
struct CharacterRow {
    anime_id: i32,
    #[sqlx(flatten)]
    character: Character,
}

/// Fills `tags` and `characters`, which live in their own tables.
async fn attach(pool: &SqlitePool, animes: &mut [Anime]) -> Result<()> {
    if animes.is_empty() {
        return Ok(());
    }
    let mut qb = QueryBuilder::<Sqlite>::new(
        "SELECT at.anime_id, t.id, t.name FROM anime_tags at JOIN tags t ON t.id = at.tag_id WHERE at.anime_id IN (",
    );
    let mut sep = qb.separated(", ");
    for a in animes.iter() {
        sep.push_bind(a.id);
    }
    qb.push(") ORDER BY t.name COLLATE NOCASE");
    let rows: Vec<(i32, i32, String)> = qb.build_query_as().fetch_all(pool).await?;
    let mut by_anime: HashMap<i32, Vec<Tag>> = HashMap::new();
    for (anime_id, id, name) in rows {
        by_anime.entry(anime_id).or_default().push(Tag { id, name });
    }
    for a in animes.iter_mut() {
        a.tags = by_anime.remove(&a.id).unwrap_or_default();
    }

    let mut qb = QueryBuilder::<Sqlite>::new(
        "SELECT anime_id, id, name, image_path, voice_actor_id FROM characters WHERE anime_id IN (",
    );
    let mut sep = qb.separated(", ");
    for a in animes.iter() {
        sep.push_bind(a.id);
    }
    qb.push(") ORDER BY position, id");
    let rows: Vec<CharacterRow> = qb.build_query_as().fetch_all(pool).await?;
    let mut by_anime: HashMap<i32, Vec<Character>> = HashMap::new();
    for r in rows {
        by_anime.entry(r.anime_id).or_default().push(r.character);
    }
    for a in animes.iter_mut() {
        a.characters = by_anime.remove(&a.id).unwrap_or_default();
    }
    Ok(())
}

fn escape_like(s: &str) -> String {
    let mut out = String::from("%");
    for c in s.chars() {
        if matches!(c, '%' | '_' | '\\') {
            out.push('\\');
        }
        out.push(c);
    }
    out.push('%');
    out
}

fn push_filters(qb: &mut QueryBuilder<'_, Sqlite>, q: &AnimeQuery) {
    qb.push(" WHERE 1 = 1");
    if let Some(s) = q.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let pat = escape_like(s);
        qb.push(" AND (title LIKE ")
            .push_bind(pat.clone())
            .push(" ESCAPE '\\' OR title_ja LIKE ")
            .push_bind(pat)
            .push(" ESCAPE '\\')");
    }
    if !q.statuses.is_empty() {
        qb.push(" AND status IN (");
        let mut sep = qb.separated(", ");
        for s in &q.statuses {
            sep.push_bind(*s);
        }
        qb.push(")");
    }
    if let Some(p) = q.platform_id {
        qb.push(" AND platform_id = ").push_bind(p);
    }
    if !q.tag_ids.is_empty() {
        qb.push(" AND id IN (SELECT anime_id FROM anime_tags WHERE tag_id IN (");
        let mut sep = qb.separated(", ");
        for t in &q.tag_ids {
            sep.push_bind(*t);
        }
        qb.push(") GROUP BY anime_id HAVING COUNT(*) = ")
            .push_bind(q.tag_ids.len() as i32)
            .push(")");
    }
    if let Some(r) = q.min_rating {
        qb.push(" AND rating >= ").push_bind(r);
    }
    if let Some(s) = q.studio.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        qb.push(" AND studio LIKE ")
            .push_bind(escape_like(s))
            .push(" ESCAPE '\\'");
    }
    if q.favorites {
        qb.push(" AND favorite_position IS NOT NULL");
    }
}

pub async fn list(pool: &SqlitePool, mut q: AnimeQuery) -> Result<Page<Anime>> {
    q.tag_ids.sort_unstable();
    q.tag_ids.dedup();
    let per_page = q.per_page.clamp(1, 100);
    let page = q.page.max(1);

    let mut count = QueryBuilder::<Sqlite>::new("SELECT COUNT(*) FROM animes");
    push_filters(&mut count, &q);
    let (total,): (i32,) = count.build_query_as().fetch_one(pool).await?;

    let mut qb = QueryBuilder::<Sqlite>::new(format!("SELECT {COLUMNS} FROM animes"));
    push_filters(&mut qb, &q);
    let dir = match q.dir {
        SortDir::Asc => "ASC",
        SortDir::Desc => "DESC",
    };
    let order = match q.sort {
        SortKey::CreatedAt => format!("created_at {dir}"),
        SortKey::UpdatedAt => format!("updated_at {dir}"),
        SortKey::Title => format!("title COLLATE NOCASE {dir}"),
        SortKey::Rating => format!("rating {dir}"),
        // Animes without an upcoming release always go last.
        SortKey::NextRelease => format!("(release_ref_at IS NULL OR status <> 'watching'), {NEXT_RELEASE} {dir}"),
        SortKey::Favorite => format!("favorite_position {dir}, title COLLATE NOCASE {dir}"),
    };
    qb.push(format!(" ORDER BY {order}, id {dir} LIMIT "))
        .push_bind(per_page)
        .push(" OFFSET ")
        .push_bind((page - 1) * per_page);
    let mut items: Vec<Anime> = qb.build_query_as().fetch_all(pool).await?;
    attach(pool, &mut items).await?;
    Ok(Page { items, total })
}

pub async fn recent(pool: &SqlitePool, limit: i32) -> Result<Vec<Anime>> {
    let mut items: Vec<Anime> = sqlx::query_as(&format!(
        "SELECT {COLUMNS} FROM animes ORDER BY created_at DESC, id DESC LIMIT ?"
    ))
    .bind(limit.clamp(1, 50))
    .fetch_all(pool)
    .await?;
    attach(pool, &mut items).await?;
    Ok(items)
}

pub async fn schedule_candidates(pool: &SqlitePool) -> Result<Vec<Anime>> {
    let mut items: Vec<Anime> = sqlx::query_as(&format!(
        "SELECT {COLUMNS} FROM animes WHERE status = 'watching' AND release_ref_at IS NOT NULL"
    ))
    .fetch_all(pool)
    .await?;
    attach(pool, &mut items).await?;
    Ok(items)
}

pub async fn get(pool: &SqlitePool, id: i32) -> Result<Anime> {
    let mut a: Anime = sqlx::query_as(&format!("SELECT {COLUMNS} FROM animes WHERE id = ?"))
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or(Error::NotFound)?;
    attach(pool, std::slice::from_mut(&mut a)).await?;
    Ok(a)
}

async fn set_tags(tx: &mut sqlx::SqliteConnection, anime_id: i32, tag_ids: &[i32]) -> Result<()> {
    sqlx::query("DELETE FROM anime_tags WHERE anime_id = ?")
        .bind(anime_id)
        .execute(&mut *tx)
        .await?;
    for t in tag_ids {
        sqlx::query("INSERT INTO anime_tags (anime_id, tag_id) VALUES (?, ?)")
            .bind(anime_id)
            .bind(t)
            .execute(&mut *tx)
            .await?;
    }
    Ok(())
}

async fn set_characters(tx: &mut sqlx::SqliteConnection, anime_id: i32, chars: &[CharacterInput]) -> Result<()> {
    sqlx::query("DELETE FROM characters WHERE anime_id = ?")
        .bind(anime_id)
        .execute(&mut *tx)
        .await?;
    for (position, c) in chars.iter().enumerate() {
        sqlx::query(
            "INSERT INTO characters (anime_id, position, name, image_path, voice_actor_id) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(anime_id)
        .bind(position as i32)
        .bind(&c.name)
        .bind(&c.image_path)
        .bind(c.voice_actor_id)
        .execute(&mut *tx)
        .await?;
    }
    Ok(())
}

/// Every image file an anime references.
fn images_of(a: &Anime) -> Vec<String> {
    a.image_path
        .iter()
        .chain(a.characters.iter().filter_map(|c| c.image_path.as_ref()))
        .cloned()
        .collect()
}

pub async fn create(pool: &SqlitePool, input: AnimeInput) -> Result<Anime> {
    let a = validate(input)?;
    let mut tx = pool.begin().await?;
    let (id,): (i32,) = sqlx::query_as(
        "INSERT INTO animes (title, title_ja, description, user_comment, rating, image_path, seasons, status, \
         release_ref_at, release_ref_episode, studio, author, platform_id, url) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
    )
    .bind(&a.title)
    .bind(&a.title_ja)
    .bind(&a.description)
    .bind(&a.user_comment)
    .bind(a.rating)
    .bind(&a.image_path)
    .bind(a.seasons)
    .bind(a.status)
    .bind(&a.release_ref_at)
    .bind(a.release_ref_episode)
    .bind(&a.studio)
    .bind(&a.author)
    .bind(a.platform_id)
    .bind(&a.url)
    .fetch_one(&mut *tx)
    .await?;
    set_tags(&mut tx, id, &a.tag_ids).await?;
    set_characters(&mut tx, id, &a.characters).await?;
    tx.commit().await?;
    get(pool, id).await
}

/// Returns the updated anime and the image files it no longer uses.
pub async fn update(pool: &SqlitePool, id: i32, input: AnimeInput) -> Result<(Anime, Vec<String>)> {
    let a = validate(input)?;
    let old = get(pool, id).await?;
    let mut tx = pool.begin().await?;
    sqlx::query(
        "UPDATE animes SET title = ?, title_ja = ?, description = ?, user_comment = ?, rating = ?, image_path = ?, \
         seasons = ?, status = ?, release_ref_at = ?, release_ref_episode = ?, studio = ?, author = ?, platform_id = ?, url = ?, \
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
    )
    .bind(&a.title)
    .bind(&a.title_ja)
    .bind(&a.description)
    .bind(&a.user_comment)
    .bind(a.rating)
    .bind(&a.image_path)
    .bind(a.seasons)
    .bind(a.status)
    .bind(&a.release_ref_at)
    .bind(a.release_ref_episode)
    .bind(&a.studio)
    .bind(&a.author)
    .bind(a.platform_id)
    .bind(&a.url)
    .bind(id)
    .execute(&mut *tx)
    .await?;
    set_tags(&mut tx, id, &a.tag_ids).await?;
    set_characters(&mut tx, id, &a.characters).await?;
    tx.commit().await?;
    let new = get(pool, id).await?;
    let kept = images_of(&new);
    let stale = images_of(&old).into_iter().filter(|p| !kept.contains(p)).collect();
    Ok((new, stale))
}

/// Returns the image files the deleted anime and its characters used.
pub async fn delete(pool: &SqlitePool, id: i32) -> Result<Vec<String>> {
    let images = match get(pool, id).await {
        Ok(a) => images_of(&a),
        Err(Error::NotFound) => return Ok(vec![]),
        Err(e) => return Err(e),
    };
    sqlx::query("DELETE FROM animes WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(images)
}

/// Every anime, unpaginated: `list` caps pages at 100.
pub async fn all(pool: &SqlitePool) -> Result<Vec<Anime>> {
    let mut items: Vec<Anime> = sqlx::query_as(&format!("SELECT {COLUMNS} FROM animes ORDER BY id"))
        .fetch_all(pool)
        .await?;
    attach(pool, &mut items).await?;
    Ok(items)
}

/// Every favorite in its manual order, unpaginated so the whole list can be reordered.
pub async fn favorites(pool: &SqlitePool) -> Result<Vec<Anime>> {
    let mut items: Vec<Anime> = sqlx::query_as(&format!(
        "SELECT {COLUMNS} FROM animes WHERE favorite_position IS NOT NULL \
         ORDER BY favorite_position, title COLLATE NOCASE, id"
    ))
    .fetch_all(pool)
    .await?;
    attach(pool, &mut items).await?;
    Ok(items)
}

/// A new favorite goes to the end of the list.
pub async fn set_favorite(pool: &SqlitePool, id: i32, favorite: bool) -> Result<()> {
    let sql = if favorite {
        "UPDATE animes SET favorite_position = \
         (SELECT COALESCE(MAX(favorite_position), -1) + 1 FROM animes) \
         WHERE id = ? AND favorite_position IS NULL"
    } else {
        "UPDATE animes SET favorite_position = NULL WHERE id = ?"
    };
    sqlx::query(sql).bind(id).execute(pool).await?;
    Ok(())
}

/// `ids` is the whole favorites list in its new order.
pub async fn reorder_favorites(pool: &SqlitePool, ids: &[i32]) -> Result<()> {
    let mut tx = pool.begin().await?;
    for (position, id) in ids.iter().enumerate() {
        sqlx::query("UPDATE animes SET favorite_position = ? WHERE id = ? AND favorite_position IS NOT NULL")
            .bind(position as i32)
            .bind(id)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn list_favorites(state: State<'_, AppState>) -> std::result::Result<Vec<Anime>, String> {
    to_cmd(favorites(&state.pool).await)
}

#[tauri::command]
#[specta::specta]
pub async fn set_anime_favorite(
    state: State<'_, AppState>,
    id: i32,
    favorite: bool,
) -> std::result::Result<(), String> {
    to_cmd(set_favorite(&state.pool, id, favorite).await)
}

#[tauri::command]
#[specta::specta]
pub async fn reorder_anime_favorites(state: State<'_, AppState>, ids: Vec<i32>) -> std::result::Result<(), String> {
    to_cmd(reorder_favorites(&state.pool, &ids).await)
}

#[tauri::command]
#[specta::specta]
pub async fn list_animes(state: State<'_, AppState>, query: AnimeQuery) -> std::result::Result<Page<Anime>, String> {
    to_cmd(list(&state.pool, query).await)
}

#[tauri::command]
#[specta::specta]
pub async fn recent_animes(state: State<'_, AppState>, limit: i32) -> std::result::Result<Vec<Anime>, String> {
    to_cmd(recent(&state.pool, limit).await)
}

#[tauri::command]
#[specta::specta]
pub async fn list_schedule_candidates(state: State<'_, AppState>) -> std::result::Result<Vec<Anime>, String> {
    to_cmd(schedule_candidates(&state.pool).await)
}

#[tauri::command]
#[specta::specta]
pub async fn get_anime(state: State<'_, AppState>, id: i32) -> std::result::Result<Anime, String> {
    to_cmd(get(&state.pool, id).await)
}

#[tauri::command]
#[specta::specta]
pub async fn create_anime(state: State<'_, AppState>, input: AnimeInput) -> std::result::Result<Anime, String> {
    to_cmd(create(&state.pool, input).await)
}

#[tauri::command]
#[specta::specta]
pub async fn update_anime(
    state: State<'_, AppState>,
    id: i32,
    input: AnimeInput,
) -> std::result::Result<Anime, String> {
    let (anime, stale) = to_cmd(update(&state.pool, id, input).await)?;
    remove_unused(&state, stale).await?;
    Ok(anime)
}

#[tauri::command]
#[specta::specta]
pub async fn delete_anime(state: State<'_, AppState>, id: i32) -> std::result::Result<(), String> {
    let images = to_cmd(delete(&state.pool, id).await)?;
    remove_unused(&state, images).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::{platform, tag};
    use crate::db;
    use crate::models::{PlatformInput, Status};

    fn input(title: &str) -> AnimeInput {
        AnimeInput {
            title: title.into(),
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
        }
    }

    fn query(per_page: i32) -> AnimeQuery {
        AnimeQuery {
            page: 1,
            per_page,
            ..Default::default()
        }
    }

    #[tokio::test]
    async fn crud_roundtrip() {
        let pool = db::memory().await;
        let t = tag::create(&pool, "Action").await.unwrap();
        let mut i = input("  Frieren ");
        i.tag_ids = vec![t.id, t.id];
        i.studio = Some("  ".into());
        i.author = Some(" Kanehito Yamada ".into());
        i.url = Some(" https://x.tv/frieren ".into());
        let a = create(&pool, i).await.unwrap();
        assert_eq!(a.title, "Frieren");
        assert_eq!(a.url.as_deref(), Some("https://x.tv/frieren"));
        assert_eq!(a.studio, None);
        assert_eq!(a.author.as_deref(), Some("Kanehito Yamada"));
        assert_eq!(a.tags, vec![t.clone()]);

        let mut u = input("Frieren 2");
        u.image_path = Some("x.webp".into());
        let (a2, stale) = update(&pool, a.id, u).await.unwrap();
        assert_eq!(a2.title, "Frieren 2");
        assert!(a2.tags.is_empty());
        assert!(stale.is_empty());

        let (_, stale) = update(&pool, a.id, input("Frieren 3")).await.unwrap();
        assert_eq!(stale, vec!["x.webp"]);

        assert!(delete(&pool, a.id).await.unwrap().is_empty());
        assert!(matches!(get(&pool, a.id).await, Err(Error::NotFound)));
    }

    #[tokio::test]
    async fn validation_rejects_bad_input() {
        let pool = db::memory().await;
        assert!(create(&pool, input(" ")).await.is_err());
        let mut i = input("A");
        i.rating = 6;
        assert!(create(&pool, i).await.is_err());
        let mut i = input("A");
        i.release_ref_at = Some("2024-13".into());
        assert!(create(&pool, i).await.is_err());
        let mut i = input("A");
        i.image_path = Some("../secret".into());
        assert!(create(&pool, i).await.is_err());
    }

    #[tokio::test]
    async fn pagination_sort_and_filters() {
        let pool = db::memory().await;
        let p = platform::create(
            &pool,
            PlatformInput {
                name: "Crunchy".into(),
                url: None,
                color: "#FF0000".into(),
            },
        )
        .await
        .unwrap();
        let t1 = tag::create(&pool, "a").await.unwrap();
        let t2 = tag::create(&pool, "b").await.unwrap();
        for n in 0..12 {
            let mut i = input(&format!("Anime {n:02}"));
            i.rating = n % 5 + 1;
            if n % 2 == 0 {
                i.platform_id = Some(p.id);
                i.tag_ids = vec![t1.id];
            }
            if n % 4 == 0 {
                i.tag_ids = vec![t1.id, t2.id];
                i.status = Status::Dropped;
            }
            create(&pool, i).await.unwrap();
        }

        let page1 = list(&pool, query(10)).await.unwrap();
        assert_eq!(page1.total, 12);
        assert_eq!(page1.items.len(), 10);
        assert_eq!(page1.items[0].title, "Anime 11"); // created_at DESC, id DESC tie-break
        let page2 = list(&pool, AnimeQuery { page: 2, ..query(10) }).await.unwrap();
        assert_eq!(page2.items.len(), 2);

        let by_title = list(
            &pool,
            AnimeQuery {
                sort: SortKey::Title,
                dir: SortDir::Asc,
                ..query(3)
            },
        )
        .await
        .unwrap();
        assert_eq!(by_title.items[0].title, "Anime 00");

        let q = AnimeQuery {
            platform_id: Some(p.id),
            ..query(50)
        };
        assert_eq!(list(&pool, q).await.unwrap().total, 6);
        let q = AnimeQuery {
            tag_ids: vec![t1.id, t2.id],
            ..query(50)
        };
        assert_eq!(list(&pool, q).await.unwrap().total, 3);
        let q = AnimeQuery {
            statuses: vec![Status::Dropped],
            ..query(50)
        };
        assert_eq!(list(&pool, q).await.unwrap().total, 3);
        let q = AnimeQuery {
            min_rating: Some(5),
            ..query(50)
        };
        assert_eq!(list(&pool, q).await.unwrap().total, 2);
        let q = AnimeQuery {
            search: Some("e 1".into()),
            ..query(50)
        };
        assert_eq!(list(&pool, q).await.unwrap().total, 2);
        let q = AnimeQuery {
            search: Some("%".into()),
            ..query(50)
        };
        assert_eq!(list(&pool, q).await.unwrap().total, 0);

        assert_eq!(recent(&pool, 5).await.unwrap().len(), 5);
    }

    #[tokio::test]
    async fn next_release_sort_puts_unscheduled_last() {
        let pool = db::memory().await;
        create(&pool, input("none")).await.unwrap();
        let mut i = input("soon");
        i.release_ref_at = Some("2020-01-06T20:30".into());
        i.release_ref_episode = Some(1);
        create(&pool, i).await.unwrap();
        for dir in [SortDir::Asc, SortDir::Desc] {
            let r = list(
                &pool,
                AnimeQuery {
                    sort: SortKey::NextRelease,
                    dir,
                    ..query(10)
                },
            )
            .await
            .unwrap();
            assert_eq!(r.items[0].title, "soon");
        }
        let c = schedule_candidates(&pool).await.unwrap();
        assert_eq!(c.len(), 1);
    }

    #[tokio::test]
    async fn favorites_append_reorder_and_remove() {
        let pool = db::memory().await;
        let a = create(&pool, input("A")).await.unwrap();
        let b = create(&pool, input("B")).await.unwrap();
        create(&pool, input("C")).await.unwrap();
        let favs = |pool: SqlitePool| async move {
            let q = AnimeQuery {
                favorites: true,
                sort: SortKey::Favorite,
                dir: SortDir::Asc,
                ..query(10)
            };
            let r = list(&pool, q).await.unwrap();
            r.items.into_iter().map(|x| x.title).collect::<Vec<_>>()
        };
        set_favorite(&pool, b.id, true).await.unwrap();
        set_favorite(&pool, a.id, true).await.unwrap();
        set_favorite(&pool, b.id, true).await.unwrap(); // already a favorite: keeps its rank
        assert_eq!(favs(pool.clone()).await, ["B", "A"]);

        reorder_favorites(&pool, &[a.id, b.id]).await.unwrap();
        assert_eq!(favs(pool.clone()).await, ["A", "B"]);
        let all: Vec<_> = favorites(&pool).await.unwrap().into_iter().map(|x| x.title).collect();
        assert_eq!(all, ["A", "B"]);

        set_favorite(&pool, a.id, false).await.unwrap();
        assert_eq!(favs(pool.clone()).await, ["B"]);
        assert_eq!(get(&pool, a.id).await.unwrap().favorite_position, None);
    }

    #[tokio::test]
    async fn deletes_cascade_and_set_null() {
        let pool = db::memory().await;
        let p = platform::create(
            &pool,
            PlatformInput {
                name: "P".into(),
                url: None,
                color: "#000000".into(),
            },
        )
        .await
        .unwrap();
        let t = tag::create(&pool, "x").await.unwrap();
        let mut i = input("A");
        i.platform_id = Some(p.id);
        i.tag_ids = vec![t.id];
        let a = create(&pool, i).await.unwrap();

        tag::delete(&pool, t.id).await.unwrap();
        platform::delete(&pool, p.id).await.unwrap();
        let a = get(&pool, a.id).await.unwrap();
        assert!(a.tags.is_empty());
        assert_eq!(a.platform_id, None);

        let t = tag::create(&pool, "y").await.unwrap();
        let mut i = input("B");
        i.tag_ids = vec![t.id];
        let b = create(&pool, i).await.unwrap();
        delete(&pool, b.id).await.unwrap();
        let (n,): (i32,) = sqlx::query_as("SELECT COUNT(*) FROM anime_tags")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(n, 0);
    }

    #[tokio::test]
    async fn tag_create_is_idempotent() {
        let pool = db::memory().await;
        let a = tag::create(&pool, "Shōnen").await.unwrap();
        let b = tag::create(&pool, " Shōnen ").await.unwrap();
        assert_eq!(a, b);
    }
}
