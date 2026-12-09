-- Marketing Officer workspace: strategy recommendations for the Admins, and a
-- leads (prospective clients) tracker.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
-- Nothing here is deleted: a strategy is withdrawn or rejected, a lead is
-- marked Not interested.

CREATE TABLE IF NOT EXISTS marketing_strategies (
  id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title            TEXT NOT NULL,
  business         TEXT NOT NULL DEFAULT 'AFYA_NYUMBANI'
                   CHECK (business IN ('AFYA_NYUMBANI', 'AN_GROUP', 'BOTH')),
  category         TEXT NOT NULL DEFAULT 'OTHER'
                   CHECK (category IN ('SOCIAL_MEDIA', 'CONTENT', 'ADVERTISING', 'PARTNERSHIPS', 'EVENTS',
                                       'PRICING', 'REFERRALS', 'TENDERS', 'OTHER')),
  details          TEXT NOT NULL,
  expected_result  TEXT,
  estimated_budget DECIMAL(14,2) CHECK (estimated_budget IS NULL OR estimated_budget >= 0),
  priority         TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH')),
  status           TEXT NOT NULL DEFAULT 'SUBMITTED'
                   CHECK (status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'DONE', 'WITHDRAWN')),
  admin_response   TEXT,
  reviewed_by_id   TEXT REFERENCES users(id),
  reviewed_at      TIMESTAMPTZ,
  created_by_id    TEXT NOT NULL REFERENCES users(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS marketing_strategies_status_idx ON marketing_strategies (status);

CREATE TABLE IF NOT EXISTS marketing_leads (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name            TEXT NOT NULL,
  organization    TEXT,
  phone           TEXT,
  email           TEXT,
  location        TEXT,
  business        TEXT NOT NULL DEFAULT 'AFYA_NYUMBANI'
                  CHECK (business IN ('AFYA_NYUMBANI', 'AN_GROUP', 'BOTH')),
  interest        TEXT,
  source          TEXT NOT NULL DEFAULT 'OTHER'
                  CHECK (source IN ('FACEBOOK', 'INSTAGRAM', 'WHATSAPP', 'TIKTOK', 'WEBSITE', 'REFERRAL',
                                    'WALK_IN', 'PHONE_CALL', 'EVENT', 'FIELD_VISIT', 'OTHER')),
  status          TEXT NOT NULL DEFAULT 'NEW'
                  CHECK (status IN ('NEW', 'CONTACTED', 'INTERESTED', 'CONVERTED', 'NOT_INTERESTED')),
  next_follow_up  DATE,
  last_contact    DATE,
  notes           TEXT,
  created_by_id   TEXT NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS marketing_leads_follow_up_idx ON marketing_leads (next_follow_up)
  WHERE status NOT IN ('CONVERTED', 'NOT_INTERESTED');
