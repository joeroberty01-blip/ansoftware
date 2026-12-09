-- Clients & Follow-ups: a lead can become a booking (a service request) before
-- it becomes a patient; this links the two so the history stays in one line.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
ALTER TABLE marketing_leads ADD COLUMN IF NOT EXISTS converted_booking_id TEXT REFERENCES bookings(id);
CREATE INDEX IF NOT EXISTS marketing_leads_booking_idx ON marketing_leads (converted_booking_id)
  WHERE converted_booking_id IS NOT NULL;
