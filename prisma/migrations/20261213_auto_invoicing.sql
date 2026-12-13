-- Automatic client invoicing. Each billing schedule invoices one client for
-- a fixed amount on its own date and window (weekly, every 2 weeks, monthly,
-- every 3 months), with its own days to pay. A daily job creates the invoice,
-- then emails and texts it to the client; WhatsApp stays with the Admin.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
CREATE TABLE IF NOT EXISTS client_billing_schedules (
  id                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  client_id          TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  description        TEXT NOT NULL,
  amount             DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  apply_vat          BOOLEAN NOT NULL DEFAULT false,
  cycle              TEXT NOT NULL CHECK (cycle IN ('WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY')),
  anchor_day         INT NOT NULL CHECK (anchor_day BETWEEN 1 AND 31),
  next_invoice_date  DATE NOT NULL,
  days_to_pay        INT NOT NULL DEFAULT 7 CHECK (days_to_pay BETWEEN 0 AND 90),
  send_email         BOOLEAN NOT NULL DEFAULT true,
  send_sms           BOOLEAN NOT NULL DEFAULT true,
  active             BOOLEAN NOT NULL DEFAULT true,
  created_by_id      TEXT NOT NULL REFERENCES users(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_billing_schedules_due ON client_billing_schedules(next_invoice_date) WHERE active;

-- Which schedule and window an invoice was made for: never twice for the same window.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS auto_schedule_id TEXT REFERENCES client_billing_schedules(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS auto_period_start DATE;
CREATE UNIQUE INDEX IF NOT EXISTS invoices_auto_once_per_window
  ON invoices(auto_schedule_id, auto_period_start) WHERE auto_schedule_id IS NOT NULL;

-- Every email or SMS sent (or not) for an invoice.
CREATE TABLE IF NOT EXISTS invoice_deliveries (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  invoice_id  TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  channel     TEXT NOT NULL CHECK (channel IN ('EMAIL', 'SMS')),
  status      TEXT NOT NULL CHECK (status IN ('SENT', 'FAILED', 'SKIPPED')),
  detail      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_invoice_deliveries_invoice ON invoice_deliveries(invoice_id);
