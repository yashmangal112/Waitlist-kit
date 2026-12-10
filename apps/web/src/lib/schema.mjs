// Single source of truth for the database schema.
// Used by `npm run db:init` and applied automatically (idempotently) on first request.
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS projects (
  id              text PRIMARY KEY,
  name            text NOT NULL DEFAULT 'My waitlist',
  pk_test         text NOT NULL UNIQUE,          -- public, safe to show again
  pk_live         text NOT NULL UNIQUE,          -- public, safe to show again
  sk_hash         text NOT NULL UNIQUE,          -- sha256(secret key); the secret itself is never stored
  rk_hash         text UNIQUE,                   -- sha256(read-only key), optional
  rc_hash         text NOT NULL UNIQUE,          -- sha256(recovery code)
  allowed_origins text[] NOT NULL DEFAULT '{}',  -- browser origins allowed to POST /join with the live key
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS retired_public_keys (
  key         text PRIMARY KEY,
  project_id  text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  mode        text NOT NULL CHECK (mode IN ('test','live')),
  expires_at  timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS signups (
  id          bigserial PRIMARY KEY,
  project_id  text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  mode        text NOT NULL CHECK (mode IN ('test','live')),
  email       text NOT NULL,
  origin      text,
  metadata    jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, mode, email)
);
CREATE INDEX IF NOT EXISTS signups_project_mode_id ON signups (project_id, mode, id DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket       text NOT NULL,
  window_start bigint NOT NULL,
  count        integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);
`;
