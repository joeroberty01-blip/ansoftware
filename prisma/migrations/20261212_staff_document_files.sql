-- Staff documents: keep the file itself in the database (like patient documents),
-- so uploads work on Vercel without a file store.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
CREATE TABLE IF NOT EXISTS staff_document_files (
  document_id TEXT PRIMARY KEY REFERENCES staff_documents(id) ON DELETE CASCADE,
  data        BYTEA NOT NULL,
  mime_type   TEXT NOT NULL,
  file_name   TEXT,
  file_size   INT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
