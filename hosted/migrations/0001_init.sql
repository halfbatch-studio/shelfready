-- One row per app address. The token itself is never stored, only its SHA-256.
CREATE TABLE apps (
  slug TEXT PRIMARY KEY,
  token_hash TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'removed')),
  current_version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Every published version is kept, so a dated policy history can be shown later.
CREATE TABLE versions (
  slug TEXT NOT NULL REFERENCES apps(slug),
  version INTEGER NOT NULL,
  app_name TEXT NOT NULL,
  policy_updated TEXT NOT NULL,
  impressum_url TEXT NOT NULL DEFAULT '',
  hash TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (slug, version)
);

CREATE TABLE pages (
  slug TEXT NOT NULL,
  version INTEGER NOT NULL,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  markdown TEXT NOT NULL,
  PRIMARY KEY (slug, version, name),
  FOREIGN KEY (slug, version) REFERENCES versions(slug, version)
);
