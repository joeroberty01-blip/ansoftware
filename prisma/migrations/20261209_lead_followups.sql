-- Client follow-ups: a log of every call, WhatsApp or visit to a lead, and a
-- link to the patient (home care) or AN Group client the lead became.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
CREATE TABLE IF NOT EXISTS marketing_lead_followups (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  lead_id         TEXT NOT NULL REFERENCES marketing_leads(id),
  contacted_on    DATE NOT NULL,
  method          TEXT NOT NULL
                  CHECK (method IN ('CALL', 'WHATSAPP', 'SMS', 'VISIT', 'MEETING', 'EMAIL', 'OTHER')),
  outcome         TEXT NOT NULL,
  status_after    TEXT,
  next_follow_up  DATE,
  created_by_id   TEXT NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS marketing_lead_followups_lead_idx ON marketing_lead_followups (lead_id, contacted_on DESC);

ALTER TABLE marketing_leads ADD COLUMN IF NOT EXISTS converted_patient_id TEXT REFERENCES patients(id);
ALTER TABLE marketing_leads ADD COLUMN IF NOT EXISTS converted_an_client_id TEXT REFERENCES an_clients(id);
ALTER TABLE marketing_leads ADD COLUMN IF NOT EXISTS converted_at TIMESTAMPTZ;
