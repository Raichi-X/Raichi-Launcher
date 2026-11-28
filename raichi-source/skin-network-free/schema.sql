CREATE TABLE IF NOT EXISTS skin_users (
  username_key TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  skin_hash TEXT,
  model TEXT NOT NULL DEFAULT 'default',
  skin_png BLOB,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS skin_users_skin_hash ON skin_users(skin_hash);

-- Maps the official offline-mode UUID algorithm to a claimed Raichi name. This
-- lets the client-side Authlib resolver find skins without a game-server plugin.
CREATE TABLE IF NOT EXISTS skin_profile_lookup (
  offline_uuid TEXT PRIMARY KEY,
  username_key TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS skin_profile_lookup_username ON skin_profile_lookup(username_key);
