-- Afya Nyumbani Home Care Services Ltd — Healthcare ERP
-- Phase 1: Auth + Finance + Billing/Invoices + Staff Management
-- Applied directly via psql (Prisma CLI cannot reach binaries.prisma.sh in this sandbox)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ================= ENUMS =================
CREATE TYPE user_role AS ENUM ('ADMIN', 'STAFF');
CREATE TYPE user_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');
CREATE TYPE profession AS ENUM ('NURSE', 'DOCTOR', 'CHW', 'ADMIN_STAFF', 'ACCOUNTANT');
CREATE TYPE employment_status AS ENUM ('ACTIVE', 'INACTIVE', 'TERMINATED');
CREATE TYPE leave_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE payroll_status AS ENUM ('PENDING', 'PAID');
CREATE TYPE client_type AS ENUM ('INDIVIDUAL', 'CORPORATE', 'INSURANCE');
CREATE TYPE doc_type AS ENUM ('QUOTATION', 'INVOICE', 'PROFORMA', 'TAX_INVOICE');
CREATE TYPE payment_status AS ENUM ('PENDING', 'PARTIAL', 'PAID', 'OVERDUE', 'CANCELLED');
CREATE TYPE payment_method AS ENUM ('CASH', 'MPESA', 'AIRTEL_MONEY', 'MIXX_BY_YAS', 'BANK_TRANSFER');
CREATE TYPE expense_category AS ENUM ('MISHAHARA', 'VIFAA', 'USAFIRI', 'UENDESHAJI', 'MENGINEYO');
CREATE TYPE expense_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE income_category AS ENUM ('HUDUMA', 'MSAADA', 'UWEKEZAJI', 'MENGINEYO');
CREATE TYPE stock_movement_type AS ENUM ('IN', 'OUT');
CREATE TYPE gender_type AS ENUM ('MALE', 'FEMALE', 'OTHER');
CREATE TYPE home_visit_status AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');
CREATE TYPE visit_session_type AS ENUM ('MORNING', 'AFTERNOON', 'EVENING');
CREATE TYPE visit_type AS ENUM ('FULL_TIME', 'PART_TIME');
CREATE TYPE duty_status AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED');
CREATE TYPE bill_status AS ENUM ('PENDING', 'PAID', 'OVERDUE');
CREATE TYPE marketing_platform AS ENUM ('FACEBOOK', 'INSTAGRAM', 'WHATSAPP', 'TIKTOK', 'X', 'OTHER');
CREATE TYPE booking_status AS ENUM ('NEW', 'ASSIGNED', 'COMPLETED', 'CANCELLED');
CREATE TYPE care_plan_frequency AS ENUM ('DAILY', 'WEEKLY');
CREATE TYPE care_plan_status AS ENUM ('ACTIVE', 'PAUSED', 'ENDED');

-- ================= USERS (AUTH) =================
CREATE TABLE users (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  email          TEXT UNIQUE NOT NULL,
  password_hash  TEXT NOT NULL,
  full_name      TEXT NOT NULL,
  phone          TEXT,
  role           user_role NOT NULL,
  status         user_status NOT NULL DEFAULT 'APPROVED',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= STAFF =================
CREATE TABLE staff (
  id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id              TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  staff_number         TEXT UNIQUE NOT NULL,
  photo_url            TEXT,
  profession           profession NOT NULL,
  license_number       TEXT,
  license_expiry_date  DATE,
  highest_education    TEXT,
  specialization       TEXT,
  skills               TEXT,
  certifications       TEXT,
  start_date           DATE NOT NULL,
  employment_status    employment_status NOT NULL DEFAULT 'ACTIVE',
  base_salary          DECIMAL(14,2) NOT NULL CHECK (base_salary >= 0),
  allowances           DECIMAL(14,2) NOT NULL DEFAULT 0 CHECK (allowances >= 0),
  leave_balance_days    INT NOT NULL DEFAULT 28 CHECK (leave_balance_days >= 0),
  is_chief_co          BOOLEAN NOT NULL DEFAULT false,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE leave_requests (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  staff_id       TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  start_date     DATE NOT NULL,
  end_date       DATE NOT NULL,
  days           INT NOT NULL,
  reason         TEXT NOT NULL,
  status         leave_status NOT NULL DEFAULT 'PENDING',
  decided_by_id  TEXT REFERENCES users(id),
  decided_at     TIMESTAMPTZ,
  decision_note  TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE staff_duties (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  staff_id       TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  description    TEXT,
  status         duty_status NOT NULL DEFAULT 'PENDING',
  due_date       DATE,
  assigned_by_id TEXT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_staff_duties_staff_id ON staff_duties(staff_id);

CREATE TABLE payrolls (
  id                TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  staff_id          TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  month             INT NOT NULL CHECK (month BETWEEN 1 AND 12),
  year              INT NOT NULL,
  base_salary       DECIMAL(14,2) NOT NULL CHECK (base_salary >= 0),
  allowances        DECIMAL(14,2) NOT NULL DEFAULT 0,
  nssf_deduction    DECIMAL(14,2) NOT NULL DEFAULT 0,
  paye_deduction    DECIMAL(14,2) NOT NULL DEFAULT 0,
  other_deductions  DECIMAL(14,2) NOT NULL DEFAULT 0,
  gross_pay         DECIMAL(14,2) NOT NULL CHECK (gross_pay >= 0),
  net_pay           DECIMAL(14,2) NOT NULL CHECK (net_pay >= 0),
  status            payroll_status NOT NULL DEFAULT 'PENDING',
  paid_at           TIMESTAMPTZ,
  payment_method    payment_method,
  payment_reference TEXT,
  payment_account   TEXT,
  paid_by_id        TEXT REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(staff_id, month, year)
);

-- ================= BILLING / INVOICES =================
CREATE TABLE clients (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL,
  email      TEXT,
  type       client_type NOT NULL DEFAULT 'INDIVIDUAL',
  address    TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE invoices (
  id                TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  document_number   TEXT UNIQUE NOT NULL,
  doc_type          doc_type NOT NULL DEFAULT 'INVOICE',
  client_id         TEXT NOT NULL REFERENCES clients(id),
  issue_date        TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_date          TIMESTAMPTZ,
  subtotal          DECIMAL(14,2) NOT NULL CHECK (subtotal >= 0),
  tax_amount        DECIMAL(14,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount      DECIMAL(14,2) NOT NULL CHECK (total_amount >= 0),
  amount_paid       DECIMAL(14,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  payment_status    payment_status NOT NULL DEFAULT 'PENDING',
  notes             TEXT,
  converted_from_id TEXT UNIQUE REFERENCES invoices(id),
  created_by_id     TEXT NOT NULL REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE invoice_items (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  invoice_id  TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity    DECIMAL(10,2) NOT NULL CHECK (quantity > 0),
  unit_price  DECIMAL(14,2) NOT NULL CHECK (unit_price >= 0),
  total       DECIMAL(14,2) NOT NULL CHECK (total >= 0)
);

-- Unique, automatically generated receipt number for every payment.
CREATE SEQUENCE payment_receipt_seq;

CREATE TABLE payments (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  receipt_number TEXT NOT NULL UNIQUE DEFAULT ('RCP-' || to_char(now(),'YYYY') || '-' || lpad(nextval('payment_receipt_seq')::text,5,'0')),
  invoice_id     TEXT NOT NULL REFERENCES invoices(id),
  amount         DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  method         payment_method NOT NULL,
  reference      TEXT,
  notes          TEXT,
  received_by_id TEXT NOT NULL REFERENCES users(id),
  paid_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Stand-alone printable receipts (e.g. for cash handed over outside the
-- invoice flow). Deliberately NOT summed anywhere in finance/income
-- reporting — kept in their own table so they can never be added to
-- getFinanceSummary's totals by accident.
CREATE TABLE manual_receipts (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  receipt_number TEXT UNIQUE NOT NULL,
  client_name    TEXT NOT NULL,
  phone          TEXT,
  amount         DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  method         payment_method NOT NULL,
  reference      TEXT,
  description    TEXT,
  issued_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  issued_by_id   TEXT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_manual_receipts_issued_at ON manual_receipts(issued_at);

-- ================= FINANCE / EXPENSES =================
CREATE TABLE expenses (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  category        expense_category NOT NULL,
  amount          DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  date            DATE NOT NULL,
  description     TEXT NOT NULL,
  payment_method  payment_method,
  attachment_url  TEXT,
  status          expense_status NOT NULL DEFAULT 'APPROVED',
  created_by_id   TEXT NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE other_income (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  category        income_category NOT NULL,
  amount          DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  date            DATE NOT NULL,
  source          TEXT NOT NULL,
  description     TEXT NOT NULL,
  payment_method  payment_method,
  created_by_id   TEXT NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE company_bills (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name           TEXT NOT NULL,
  category       TEXT NOT NULL,
  amount         DECIMAL(14,2) NOT NULL CHECK (amount >= 0),
  due_date       DATE NOT NULL,
  status         bill_status NOT NULL DEFAULT 'PENDING',
  paid_at        TIMESTAMPTZ,
  notes          TEXT,
  created_by_id  TEXT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_company_bills_status ON company_bills(status);

-- ================= INVENTORY =================
CREATE TABLE inventory_items (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name           TEXT NOT NULL UNIQUE,
  category       TEXT NOT NULL,
  unit           TEXT NOT NULL,
  reorder_level  INT NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE stock_movements (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  item_id        TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  movement_type  stock_movement_type NOT NULL,
  quantity       INT NOT NULL CHECK (quantity > 0),
  batch_number   TEXT,
  expiry_date    DATE,
  reference      TEXT,
  notes          TEXT,
  created_by_id  TEXT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= PATIENTS (EMR) =================
CREATE TABLE patients (
  id                      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  patient_number          TEXT UNIQUE,
  photo_url               TEXT,
  full_name               TEXT NOT NULL,
  date_of_birth           DATE,
  gender                  gender_type,
  phone                   TEXT,
  email                   TEXT,
  address                 TEXT,
  emergency_contact_name  TEXT,
  emergency_contact_phone TEXT,
  blood_type              TEXT,
  allergies               TEXT,
  chronic_conditions      TEXT,
  notes                   TEXT,
  assigned_staff_id       TEXT REFERENCES staff(id) ON DELETE SET NULL,
  created_by_id           TEXT NOT NULL REFERENCES users(id),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_patients_assigned_staff ON patients(assigned_staff_id);

CREATE TABLE patient_medications (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  patient_id      TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medication_name TEXT NOT NULL,
  dosage          TEXT,
  frequency       TEXT,
  start_date      DATE,
  end_date        DATE,
  notes           TEXT,
  -- MORNING / AFTERNOON / EVENING. Empty = legacy medication with no
  -- schedule set; the MAR then shows it in every slot.
  schedule_slots  TEXT[] NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Medication Administration Record. A row exists only once a dose has been
-- resolved (GIVEN / MISSED / REFUSED); no row for a slot means PENDING.
CREATE TABLE medication_administrations (
  id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  medication_id       TEXT NOT NULL REFERENCES patient_medications(id) ON DELETE CASCADE,
  patient_id          TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  administration_date DATE NOT NULL,
  slot                TEXT NOT NULL CHECK (slot IN ('MORNING','AFTERNOON','EVENING')),
  status              TEXT NOT NULL CHECK (status IN ('GIVEN','MISSED','REFUSED')),
  given_at            TIMESTAMPTZ,
  administered_by_id  TEXT REFERENCES users(id),
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (medication_id, administration_date, slot)
);
CREATE INDEX idx_med_admin_patient_date ON medication_administrations(patient_id, administration_date);

CREATE TABLE patient_documents (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  patient_id     TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  document_type  TEXT NOT NULL,
  notes          TEXT,
  file_name      TEXT,
  mime_type      TEXT,
  file_size      INT,
  uploaded_by_id TEXT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Uploaded file bytes live in their own table so document listings never
-- load them. Served only through an authenticated route.
CREATE TABLE patient_document_files (
  document_id TEXT PRIMARY KEY REFERENCES patient_documents(id) ON DELETE CASCADE,
  data        BYTEA NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE staff_documents (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  staff_id       TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  document_type  TEXT NOT NULL,
  file_url       TEXT NOT NULL,
  uploaded_by_id TEXT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE staff_document_files (
  document_id TEXT PRIMARY KEY REFERENCES staff_documents(id) ON DELETE CASCADE,
  data        BYTEA NOT NULL,
  mime_type   TEXT NOT NULL,
  file_name   TEXT,
  file_size   INT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= HOME VISITS =================
CREATE TABLE home_visits (
  id                TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  patient_id        TEXT NOT NULL REFERENCES patients(id),
  staff_id          TEXT REFERENCES staff(id),
  visit_date        DATE NOT NULL,
  visit_session     visit_session_type,
  visit_type        visit_type NOT NULL DEFAULT 'FULL_TIME',
  status            home_visit_status NOT NULL DEFAULT 'SCHEDULED',
  location          TEXT,
  check_in_lat      DECIMAL(9,6),
  check_in_lng      DECIMAL(9,6),
  check_in_accuracy_m DECIMAL(8,2),
  check_in_at       TIMESTAMPTZ,
  care_plan_id      TEXT,
  blood_pressure    TEXT,
  temperature       DECIMAL(4,1),
  pulse             INT CHECK (pulse IS NULL OR pulse > 0),
  weight            DECIMAL(5,2),
  height_cm         DECIMAL(5,1),
  blood_glucose     DECIMAL(5,1),
  spo2              INT CHECK (spo2 IS NULL OR spo2 BETWEEN 50 AND 100),
  food_intake       TEXT,
  treatment_notes   TEXT,
  notes             TEXT,
  created_by_id     TEXT NOT NULL REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= BOOKINGS =================
-- Incoming service requests, before (or in addition to) an existing patient
-- record. Lifecycle: NEW -> ASSIGNED (staff + patient linked) -> COMPLETED
-- (a home visit was scheduled from it) or CANCELLED.
CREATE TABLE bookings (
  id                TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  full_name         TEXT NOT NULL,
  phone             TEXT NOT NULL,
  service_type      TEXT NOT NULL,
  preferred_date    DATE,
  status            booking_status NOT NULL DEFAULT 'NEW',
  assigned_staff_id TEXT REFERENCES staff(id) ON DELETE SET NULL,
  patient_id        TEXT REFERENCES patients(id) ON DELETE SET NULL,
  notes             TEXT,
  created_by_id     TEXT NOT NULL REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_bookings_status ON bookings(status);
CREATE INDEX idx_bookings_patient ON bookings(patient_id);

-- ================= CARE PLANS =================
-- A recurring-visit schedule for a patient. "Generate Visits" reads the
-- plan's rule and inserts SCHEDULED home_visits rows for each matching day
-- in [start_date, end_date], skipping any that already exist.
CREATE TABLE care_plans (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  patient_id     TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  staff_id       TEXT REFERENCES staff(id) ON DELETE SET NULL,
  frequency      care_plan_frequency NOT NULL DEFAULT 'DAILY',
  weekdays       INT[],
  sessions       TEXT[] NOT NULL,
  start_date     DATE NOT NULL,
  end_date       DATE NOT NULL,
  status         care_plan_status NOT NULL DEFAULT 'ACTIVE',
  notes          TEXT,
  created_by_id  TEXT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);
CREATE INDEX idx_care_plans_patient ON care_plans(patient_id);
CREATE INDEX idx_care_plans_status ON care_plans(status);

ALTER TABLE home_visits
  ADD CONSTRAINT home_visits_care_plan_id_fkey
  FOREIGN KEY (care_plan_id) REFERENCES care_plans(id) ON DELETE SET NULL;
CREATE INDEX idx_home_visits_care_plan ON home_visits(care_plan_id);

-- ================= AUDIT LOG =================
CREATE TABLE audit_logs (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT NOT NULL REFERENCES users(id),
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  TEXT,
  amount     DECIMAL(14,2),
  meta       JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= MARKETING =================
CREATE TABLE marketing_posts (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title          TEXT NOT NULL,
  content        TEXT NOT NULL,
  platform       marketing_platform NOT NULL DEFAULT 'OTHER',
  ai_generated   BOOLEAN NOT NULL DEFAULT false,
  created_by_id  TEXT NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_marketing_posts_created_at ON marketing_posts(created_at);

-- ================= APP SETTINGS (generic key/value) =================
CREATE TABLE app_settings (
  key         TEXT PRIMARY KEY,
  value       TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= INDEXES =================
CREATE INDEX idx_invoices_client ON invoices(client_id);
CREATE INDEX idx_invoices_status ON invoices(payment_status);
CREATE INDEX idx_payments_invoice ON payments(invoice_id);
CREATE INDEX idx_expenses_date ON expenses(date);
CREATE INDEX idx_payrolls_staff ON payrolls(staff_id);
CREATE INDEX idx_leave_staff ON leave_requests(staff_id);
CREATE INDEX idx_audit_user ON audit_logs(user_id);
CREATE INDEX idx_stock_movements_item ON stock_movements(item_id);
CREATE INDEX idx_stock_movements_expiry ON stock_movements(expiry_date);
CREATE INDEX idx_inventory_items_name ON inventory_items(name);
CREATE INDEX idx_patient_medications_patient ON patient_medications(patient_id);
CREATE INDEX idx_patient_documents_patient ON patient_documents(patient_id);
CREATE INDEX idx_patients_name ON patients(full_name);
CREATE INDEX idx_home_visits_patient ON home_visits(patient_id);
CREATE INDEX idx_home_visits_staff ON home_visits(staff_id);
CREATE INDEX idx_home_visits_date ON home_visits(visit_date);
CREATE INDEX idx_home_visits_patient_date ON home_visits(patient_id, visit_date);

-- ================= PUSH NOTIFICATIONS =================

-- One row per browser/phone that allowed notifications.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint         TEXT NOT NULL UNIQUE,
  p256dh           TEXT NOT NULL,
  auth             TEXT NOT NULL,
  user_agent       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_success_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id);

-- Every alert we send. dedupe_key makes each alert go out once, even if the
-- scheduler fires twice (e.g. "session:2026-11-14:MORNING:<userId>").
CREATE TABLE IF NOT EXISTS notification_log (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,
  dedupe_key  TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  url         TEXT,
  delivered   INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notification_log_user ON notification_log(user_id, created_at DESC);

-- Idempotent: safe to run more than once.
CREATE TABLE IF NOT EXISTS password_reset_codes (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash   TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  attempts    INT NOT NULL DEFAULT 0,
  used_at     TIMESTAMPTZ,
  request_ip  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_codes_user
  ON password_reset_codes(user_id, created_at DESC);

-- Lead follow-up for bookings: where each request came from, when to
-- contact it next, and a log of every call or message.
-- Idempotent: safe to run more than once.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS source TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS source_detail TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS next_follow_up_date DATE;

CREATE INDEX IF NOT EXISTS idx_bookings_follow_up
  ON bookings(next_follow_up_date)
  WHERE status IN ('NEW', 'ASSIGNED');

CREATE TABLE IF NOT EXISTS booking_followups (
  id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  booking_id           TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  channel              TEXT NOT NULL,
  note                 TEXT NOT NULL,
  next_follow_up_date  DATE,
  created_by_id        TEXT NOT NULL REFERENCES users(id),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_booking_followups_booking
  ON booking_followups(booking_id, created_at DESC);

-- Staff attendance: check in on arrival at a patient's home and check out
-- on leaving, each with GPS (and a selfie on check-in), compared with the
-- patient's saved home location.
-- Additive and idempotent: safe to run more than once; changes no existing rows.

ALTER TABLE patients ADD COLUMN IF NOT EXISTS home_lat DECIMAL(9,6);
ALTER TABLE patients ADD COLUMN IF NOT EXISTS home_lng DECIMAL(9,6);
ALTER TABLE patients ADD COLUMN IF NOT EXISTS home_location_set_at TIMESTAMPTZ;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS home_location_set_by TEXT REFERENCES users(id);

CREATE TABLE IF NOT EXISTS staff_attendance (
  id                     TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  staff_id               TEXT NOT NULL REFERENCES staff(id),
  patient_id             TEXT REFERENCES patients(id),
  work_date              DATE NOT NULL,
  check_in_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  check_in_lat           DECIMAL(9,6) NOT NULL,
  check_in_lng           DECIMAL(9,6) NOT NULL,
  check_in_accuracy_m    DECIMAL(8,2),
  check_in_distance_m    INT,
  late_minutes           INT NOT NULL DEFAULT 0,
  check_out_at           TIMESTAMPTZ,
  check_out_lat          DECIMAL(9,6),
  check_out_lng          DECIMAL(9,6),
  check_out_accuracy_m   DECIMAL(8,2),
  check_out_distance_m   INT,
  user_agent             TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_staff_attendance_staff_date ON staff_attendance(staff_id, work_date DESC);
CREATE INDEX IF NOT EXISTS idx_staff_attendance_date ON staff_attendance(work_date DESC);
-- At most one open shift per staff member.
CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_attendance_open
  ON staff_attendance(staff_id) WHERE check_out_at IS NULL;

-- Check-in selfies, kept apart so attendance lists stay light.
CREATE TABLE IF NOT EXISTS staff_attendance_photos (
  attendance_id  TEXT PRIMARY KEY REFERENCES staff_attendance(id),
  mime           TEXT NOT NULL,
  data           BYTEA NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= PART-TIME VISITS =================
-- Part-time visits: who visited which patient as part-time cover, and why.
-- The person is either an ERP staff member (staff_id) or someone from
-- outside the ERP (external_name). Records are never deleted: a wrong one is
-- cancelled (voided_*) and stays on file.
-- Additive and idempotent: safe to run more than once; changes no existing rows.

CREATE TABLE IF NOT EXISTS part_time_visits (
  id                TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  staff_id          TEXT REFERENCES staff(id),
  external_name     TEXT,
  external_phone    TEXT,
  patient_id        TEXT NOT NULL REFERENCES patients(id),
  visit_date        DATE NOT NULL,
  start_time        TIME,
  end_time          TIME,
  reason            TEXT NOT NULL,
  reason_note       TEXT,
  covered_staff_id  TEXT REFERENCES staff(id),
  notes             TEXT,
  voided_at         TIMESTAMPTZ,
  voided_by_id      TEXT REFERENCES users(id),
  void_reason       TEXT,
  created_by_id     TEXT NOT NULL REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((staff_id IS NULL) <> (external_name IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_part_time_visits_date ON part_time_visits(visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_part_time_visits_staff ON part_time_visits(staff_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_part_time_visits_patient ON part_time_visits(patient_id, visit_date DESC);

-- Pay for the visit: an Admin sets the amount with a reason, then marks it paid.
ALTER TABLE part_time_visits ADD COLUMN IF NOT EXISTS pay_amount DECIMAL(14,2) CHECK (pay_amount > 0);
ALTER TABLE part_time_visits ADD COLUMN IF NOT EXISTS pay_reason TEXT;
ALTER TABLE part_time_visits ADD COLUMN IF NOT EXISTS pay_set_by_id TEXT REFERENCES users(id);
ALTER TABLE part_time_visits ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
ALTER TABLE part_time_visits ADD COLUMN IF NOT EXISTS paid_by_id TEXT REFERENCES users(id);
ALTER TABLE part_time_visits ADD COLUMN IF NOT EXISTS payment_method TEXT;
ALTER TABLE part_time_visits ADD COLUMN IF NOT EXISTS payment_reference TEXT;

CREATE TABLE work_reports (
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
CREATE INDEX idx_work_reports_period ON work_reports(period_type, period_start);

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

-- Afya Insurance (see prisma/migrations/20261229_insurance.sql)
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
