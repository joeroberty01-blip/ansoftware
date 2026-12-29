-- Afya Insurance: the health cover a patient holds (insurer, member number,
-- validity) and the claims Afya Nyumbani sends the insurer for that patient's care.
-- Records are never deleted: a cover is ENDED and a claim is CANCELLED instead.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
CREATE TABLE IF NOT EXISTS patient_insurance (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  patient_id     TEXT NOT NULL REFERENCES patients(id),
  insurer        TEXT NOT NULL,
  plan_name      TEXT,
  member_number  TEXT NOT NULL,
  policy_holder  TEXT,
  relationship   TEXT NOT NULL DEFAULT 'SELF'
                 CHECK (relationship IN ('SELF', 'SPOUSE', 'CHILD', 'PARENT', 'OTHER')),
  valid_from     DATE,
  valid_to       DATE,
  status         TEXT NOT NULL DEFAULT 'ACTIVE'
                 CHECK (status IN ('ACTIVE', 'SUSPENDED', 'ENDED')),
  notes          TEXT,
  created_by_id  TEXT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS patient_insurance_patient_idx ON patient_insurance (patient_id);

CREATE SEQUENCE IF NOT EXISTS insurance_claim_seq;

CREATE TABLE IF NOT EXISTS insurance_claims (
  id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  claim_number         TEXT UNIQUE NOT NULL,
  cover_id             TEXT NOT NULL REFERENCES patient_insurance(id),
  patient_id           TEXT NOT NULL REFERENCES patients(id),
  service_date         DATE NOT NULL,
  service_description  TEXT NOT NULL,
  amount_claimed       DECIMAL(14,2) NOT NULL CHECK (amount_claimed > 0),
  amount_approved      DECIMAL(14,2) CHECK (amount_approved >= 0),
  amount_paid          DECIMAL(14,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status               TEXT NOT NULL DEFAULT 'DRAFT'
                       CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'PARTLY_PAID', 'PAID', 'REJECTED', 'CANCELLED')),
  submitted_on         DATE,
  decided_on           DATE,
  paid_on              DATE,
  rejection_reason     TEXT,
  notes                TEXT,
  created_by_id        TEXT NOT NULL REFERENCES users(id),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS insurance_claims_cover_idx ON insurance_claims (cover_id);
CREATE INDEX IF NOT EXISTS insurance_claims_status_idx ON insurance_claims (status);
