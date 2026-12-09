-- AN Group tenders: the items quoted on each tender (proforma lines), plus
-- whether a won tender has been delivered and paid.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
-- Item lines are never deleted: when a tender's items are edited the old
-- lines get removed_at and the new lines are inserted.

ALTER TABLE an_tenders ADD COLUMN IF NOT EXISTS delivery_status TEXT;
ALTER TABLE an_tenders ADD COLUMN IF NOT EXISTS payment_status TEXT;
DO $$ BEGIN
  ALTER TABLE an_tenders ADD CONSTRAINT an_tenders_delivery_status_check
    CHECK (delivery_status IN ('NOT_DELIVERED', 'PARTLY_DELIVERED', 'DELIVERED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE an_tenders ADD CONSTRAINT an_tenders_payment_status_check
    CHECK (payment_status IN ('UNPAID', 'PARTLY_PAID', 'PAID'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS an_tender_items (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tender_id      TEXT NOT NULL REFERENCES an_tenders(id),
  line_no        INTEGER NOT NULL,
  item           TEXT NOT NULL,
  unit           TEXT,
  quantity       DECIMAL(14,2) NOT NULL CHECK (quantity >= 0),
  unit_price     DECIMAL(14,2) NOT NULL CHECK (unit_price >= 0),
  remark         TEXT,
  removed_at     TIMESTAMPTZ,
  created_by_id  TEXT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS an_tender_items_tender_idx ON an_tender_items (tender_id) WHERE removed_at IS NULL;
