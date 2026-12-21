import { query, queryOne } from "../db";
import type { BillingCycle } from "../billing-cycles";

export interface BillingScheduleRow {
  id: string;
  client_id: string;
  client_name: string;
  client_phone: string;
  client_email: string | null;
  description: string;
  amount: string;
  apply_vat: boolean;
  cycle: BillingCycle;
  anchor_day: number;
  next_invoice_date: string;
  days_to_pay: number;
  send_email: boolean;
  send_sms: boolean;
  active: boolean;
  last_invoice_id: string | null;
  last_invoice_number: string | null;
  last_invoice_date: string | null;
}

export interface AutoInvoiceRow {
  id: string;
  document_number: string;
  issue_date: string;
  due_date: string | null;
  total_amount: string;
  payment_status: string;
  client_name: string;
  auto_period_start: string;
  email_status: string | null;
  email_detail: string | null;
  sms_status: string | null;
  sms_detail: string | null;
}

export async function listBillingSchedules(): Promise<BillingScheduleRow[]> {
  return query<BillingScheduleRow>(
    `SELECT s.id, s.client_id, c.name AS client_name, c.phone AS client_phone, c.email AS client_email,
            s.description, s.amount::text AS amount, s.apply_vat, s.cycle, s.anchor_day,
            s.next_invoice_date::text AS next_invoice_date, s.days_to_pay,
            s.send_email, s.send_sms, s.active,
            li.id AS last_invoice_id, li.document_number AS last_invoice_number,
            li.issue_date::date::text AS last_invoice_date
       FROM client_billing_schedules s
       JOIN clients c ON c.id = s.client_id
       LEFT JOIN LATERAL (
         SELECT i.id, i.document_number, i.issue_date FROM invoices i
          WHERE i.auto_schedule_id = s.id
          ORDER BY i.auto_period_start DESC LIMIT 1
       ) li ON true
      ORDER BY s.active DESC, s.next_invoice_date, c.name`
  );
}

export async function getBillingSchedule(id: string): Promise<{ id: string } | null> {
  return queryOne(`SELECT id FROM client_billing_schedules WHERE id = $1`, [id]);
}

export interface BillingScheduleInput {
  clientId: string;
  description: string;
  amount: string;
  applyVat: boolean;
  cycle: BillingCycle;
  nextInvoiceDate: string;
  daysToPay: number;
  sendEmail: boolean;
  sendSms: boolean;
}

/** The billing day for monthly windows is the day of the first invoice date. */
function anchorDay(date: string) {
  return Number(date.slice(8, 10));
}

export async function createBillingSchedule(input: BillingScheduleInput, userId: string): Promise<string> {
  const row = await queryOne<{ id: string }>(
    `INSERT INTO client_billing_schedules
       (client_id, description, amount, apply_vat, cycle, anchor_day, next_invoice_date,
        days_to_pay, send_email, send_sms, created_by_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    [
      input.clientId,
      input.description,
      input.amount,
      input.applyVat,
      input.cycle,
      anchorDay(input.nextInvoiceDate),
      input.nextInvoiceDate,
      input.daysToPay,
      input.sendEmail,
      input.sendSms,
      userId,
    ]
  );
  if (!row) throw new Error("Could not save the billing schedule");
  return row.id;
}

export async function updateBillingSchedule(
  id: string,
  input: BillingScheduleInput & { active: boolean }
): Promise<boolean> {
  const rows = await query(
    `UPDATE client_billing_schedules
        SET client_id = $2, description = $3, amount = $4, apply_vat = $5, cycle = $6,
            anchor_day = CASE WHEN next_invoice_date = $8::date THEN anchor_day ELSE $7 END,
            next_invoice_date = $8, days_to_pay = $9, send_email = $10, send_sms = $11,
            active = $12, updated_at = now()
      WHERE id = $1
      RETURNING id`,
    [
      id,
      input.clientId,
      input.description,
      input.amount,
      input.applyVat,
      input.cycle,
      anchorDay(input.nextInvoiceDate),
      input.nextInvoiceDate,
      input.daysToPay,
      input.sendEmail,
      input.sendSms,
      input.active,
    ]
  );
  return rows.length > 0;
}

export async function deleteBillingSchedule(id: string): Promise<boolean> {
  // Invoices already made stay; their link to the schedule is cleared.
  const rows = await query(`DELETE FROM client_billing_schedules WHERE id = $1 RETURNING id`, [id]);
  return rows.length > 0;
}

/** Latest automatic invoices with how the email and SMS went. */
export async function listRecentAutoInvoices(limit = 30): Promise<AutoInvoiceRow[]> {
  return query<AutoInvoiceRow>(
    `SELECT i.id, i.document_number, i.issue_date::date::text AS issue_date,
            i.due_date::date::text AS due_date, i.total_amount::text AS total_amount,
            i.payment_status::text AS payment_status, c.name AS client_name,
            i.auto_period_start::text AS auto_period_start,
            e.status AS email_status, e.detail AS email_detail,
            m.status AS sms_status, m.detail AS sms_detail
       FROM invoices i
       JOIN clients c ON c.id = i.client_id
       LEFT JOIN LATERAL (SELECT status, detail FROM invoice_deliveries d
                           WHERE d.invoice_id = i.id AND d.channel = 'EMAIL'
                           ORDER BY d.created_at DESC LIMIT 1) e ON true
       LEFT JOIN LATERAL (SELECT status, detail FROM invoice_deliveries d
                           WHERE d.invoice_id = i.id AND d.channel = 'SMS'
                           ORDER BY d.created_at DESC LIMIT 1) m ON true
      WHERE i.auto_schedule_id IS NOT NULL OR i.auto_period_start IS NOT NULL
      ORDER BY i.created_at DESC
      LIMIT $1`,
    [limit]
  );
}

const PAY_KEY = "invoice_payment_instructions";

/** How clients pay (M-Pesa number, bank account): added to every invoice message. */
export async function getPaymentInstructions(): Promise<string | null> {
  const row = await queryOne<{ value: string | null }>(`SELECT value FROM app_settings WHERE key = $1`, [PAY_KEY]);
  return row?.value?.trim() || null;
}

export async function setPaymentInstructions(value: string): Promise<void> {
  await query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [PAY_KEY, value.trim() || null]
  );
}

export async function recordDelivery(
  invoiceId: string,
  channel: "EMAIL" | "SMS",
  status: "SENT" | "FAILED" | "SKIPPED",
  detail: string | null
): Promise<void> {
  await query(
    `INSERT INTO invoice_deliveries (invoice_id, channel, status, detail) VALUES ($1, $2, $3, $4)`,
    [invoiceId, channel, status, detail ? detail.slice(0, 500) : null]
  );
}
