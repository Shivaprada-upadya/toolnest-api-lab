CREATE TABLE IF NOT EXISTS collections (
  id varchar(128) PRIMARY KEY,
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS collections_updated_at_idx
  ON collections (updated_at DESC);

CREATE TABLE IF NOT EXISTS environments (
  id varchar(128) PRIMARY KEY,
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS environments_updated_at_idx
  ON environments (updated_at DESC);
