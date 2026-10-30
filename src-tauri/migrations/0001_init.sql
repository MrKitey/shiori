CREATE TABLE platforms (
    id    INTEGER PRIMARY KEY AUTOINCREMENT,
    name  TEXT NOT NULL UNIQUE COLLATE NOCASE,
    url   TEXT,
    color TEXT NOT NULL DEFAULT '#ff6b8b'
);

CREATE TABLE tags (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE
);

CREATE TABLE animes (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    title               TEXT NOT NULL,
    title_ja            TEXT,
    description         TEXT,
    user_comment        TEXT,
    rating              INTEGER NOT NULL DEFAULT 3 CHECK (rating BETWEEN 1 AND 5),
    image_path          TEXT,
    seasons             INTEGER NOT NULL DEFAULT 1 CHECK (seasons >= 1),
    status              TEXT NOT NULL DEFAULT 'watching'
                        CHECK (status IN ('watching', 'completed', 'waiting_next_season', 'dropped')),
    created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    release_ref_at      TEXT, -- local date-time "YYYY-MM-DDTHH:MM" of a reference episode
    release_ref_episode INTEGER CHECK (release_ref_episode >= 0),
    studio              TEXT,
    platform_id         INTEGER REFERENCES platforms (id) ON DELETE SET NULL
);

CREATE TABLE anime_tags (
    anime_id INTEGER NOT NULL REFERENCES animes (id) ON DELETE CASCADE,
    tag_id   INTEGER NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
    PRIMARY KEY (anime_id, tag_id)
);

CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE INDEX idx_animes_created_at ON animes (created_at);
CREATE INDEX idx_animes_status ON animes (status);
CREATE INDEX idx_animes_title ON animes (title COLLATE NOCASE);
CREATE INDEX idx_anime_tags_tag ON anime_tags (tag_id);
