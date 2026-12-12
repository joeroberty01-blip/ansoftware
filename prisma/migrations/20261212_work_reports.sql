-- Work reports: every user reports on their work weekly, monthly, quarterly,
-- per term (half year) and yearly. One report per person per period; sending
-- again updates it. Admins can add a comment.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
CREATE TABLE IF NOT EXISTS work_reports (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period_type     TEXT NOT NULL CHECK (period_type IN ('WEEK', 'MONTH', 'QUARTER', 'TERM', 'YEAR')),
  period_start    DATE NOT NULL,
  period_end      DATE NOT NULL,
  achievements    TEXT NOT NULL,
  challenges      TEXT,
  next_plans      TEXT,
  support_needed  TEXT,
  admin_comment   TEXT,
  reviewed_by_id  TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT work_reports_one_per_period UNIQUE (user_id, period_type, period_start),
  CONSTRAINT work_reports_period_order CHECK (period_end >= period_start)
);
CREATE INDEX IF NOT EXISTS idx_work_reports_period ON work_reports(period_type, period_start);
