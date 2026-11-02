ALTER TABLE animes ADD COLUMN favorite_position INTEGER; -- NULL when not a favorite
CREATE INDEX idx_animes_favorite ON animes (favorite_position);
