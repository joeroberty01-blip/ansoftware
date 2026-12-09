-- AN Group: the cleaning branch of Afya Nyumbani. Its own books, kept apart
-- from the home-care finance: tenders, cleaning clients, income and expenses.
-- Records are never deleted. A tender we drop is marked NOT_BIDDING or
-- CANCELLED; a client that leaves is marked ENDED; a wrong income or expense
-- entry is voided with a reason and stays on file.
-- Additive and idempotent: safe to run more than once; changes no existing rows.

CREATE TABLE IF NOT EXISTS an_tenders (
  id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tender_number       TEXT,
  title               TEXT NOT NULL,
  procuring_entity    TEXT NOT NULL,
  category            TEXT,
  source              TEXT,
  published_date      DATE,
  deadline_date       DATE,
  deadline_time       TIME,
  tender_security     DECIMAL(14,2) CHECK (tender_security >= 0),
  bid_amount          DECIMAL(14,2) CHECK (bid_amount >= 0),
  contract_value      DECIMAL(14,2) CHECK (contract_value >= 0),
  status              TEXT NOT NULL DEFAULT 'IDENTIFIED'
                      CHECK (status IN ('IDENTIFIED', 'PREPARING', 'SUBMITTED', 'WON', 'LOST', 'NOT_BIDDING', 'CANCELLED')),
  submitted_at        DATE,
  result_date         DATE,
  responsible_user_id TEXT REFERENCES users(id),
  contact             TEXT,
  notes               TEXT,
  created_by_id       TEXT NOT NULL REFERENCES users(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_an_tenders_deadline ON an_tenders(deadline_date);

CREATE TABLE IF NOT EXISTS an_clients (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name            TEXT NOT NULL,
  client_type     TEXT NOT NULL DEFAULT 'COMPANY'
                  CHECK (client_type IN ('HOME', 'OFFICE', 'COMPANY', 'INSTITUTION', 'OTHER')),
  contact_person  TEXT,
  phone           TEXT,
  email           TEXT,
  location        TEXT,
  services        TEXT,
  billing         TEXT NOT NULL DEFAULT 'MONTHLY'
                  CHECK (billing IN ('PER_VISIT', 'WEEKLY', 'MONTHLY', 'ONE_OFF', 'CONTRACT')),
  rate            DECIMAL(14,2) CHECK (rate >= 0),
  start_date      DATE,
  end_date        DATE,
  status          TEXT NOT NULL DEFAULT 'ACTIVE'
                  CHECK (status IN ('PROSPECT', 'ACTIVE', 'PAUSED', 'ENDED')),
  tender_id       TEXT REFERENCES an_tenders(id),
  notes           TEXT,
  created_by_id   TEXT NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS an_income (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  client_id       TEXT REFERENCES an_clients(id),
  description     TEXT NOT NULL,
  amount          DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  received_date   DATE NOT NULL,
  payment_method  payment_method NOT NULL,
  reference       TEXT,
  voided_at       TIMESTAMPTZ,
  voided_by_id    TEXT REFERENCES users(id),
  void_reason     TEXT,
  created_by_id   TEXT NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_an_income_date ON an_income(received_date DESC);

CREATE TABLE IF NOT EXISTS an_expenses (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  category        TEXT NOT NULL
                  CHECK (category IN ('SUPPLIES', 'EQUIPMENT', 'TRANSPORT', 'WAGES', 'TENDER_COSTS', 'RENT_UTILITIES', 'OTHER')),
  description     TEXT NOT NULL,
  amount          DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  expense_date    DATE NOT NULL,
  payment_method  payment_method NOT NULL,
  reference       TEXT,
  client_id       TEXT REFERENCES an_clients(id),
  tender_id       TEXT REFERENCES an_tenders(id),
  voided_at       TIMESTAMPTZ,
  voided_by_id    TEXT REFERENCES users(id),
  void_reason     TEXT,
  created_by_id   TEXT NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_an_expenses_date ON an_expenses(expense_date DESC);
