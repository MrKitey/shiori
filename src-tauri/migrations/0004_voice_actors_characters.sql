CREATE TABLE voice_actors (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    last_name  TEXT NOT NULL,
    first_name TEXT NOT NULL,
    image_path TEXT
);

CREATE TABLE characters (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    anime_id       INTEGER NOT NULL REFERENCES animes (id) ON DELETE CASCADE,
    position       INTEGER NOT NULL, -- order inside the anime
    name           TEXT NOT NULL,
    image_path     TEXT,
    voice_actor_id INTEGER REFERENCES voice_actors (id) ON DELETE SET NULL
);

CREATE INDEX idx_characters_anime ON characters (anime_id, position);
CREATE INDEX idx_characters_voice_actor ON characters (voice_actor_id);
