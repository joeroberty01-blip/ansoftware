import "server-only";
import { query, queryOne, withTransaction } from "./db";
import { logAudit } from "./audit";
import { mailConfigured, sendMail } from "./mail";
import { smsConfigured, sendSms, tanzaniaMobile } from "./sms";
import { notifyOnce } from "./push";
import { insertInvoiceWithItems } from "./repo/invoices";
import { getPaymentInstructions, recordDelivery } from "./repo/billing-schedules";
import {
  addDays,
  billingWindow,
  nextBillingDate,
  shortDate,
  windowLabel,
  type BillingCycle,
} from "./billing-cycles";
import { invoiceEmail, invoiceSms, type InvoiceMessageInput } from "./invoice-messages";
import { eatToday } from "./work-report-periods";

interface ScheduleRow {
  id: string;
  client_id: string;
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
  created_by_id: string;
}

/** Most windows one schedule catches up in a single run (e.g. after a pause in the job). */
const MAX_CATCH_UP = 6;

/**
 * Makes the invoice for the schedule's next window if that date has come,
 * and moves the schedule to the window after, in one transaction. Returns
 * the new invoice id, or null when nothing was due.
 */
async function invoiceNextWindow(scheduleId: string, today: string): Promise<string | null> {
  return withTransaction(async (client) => {
    const res = await client.query<ScheduleRow>(
      `SELECT id, client_id, description, amount::text AS amount, apply_vat, cycle, anchor_day,
              next_invoice_date::text AS next_invoice_date, days_to_pay, send_email, send_sms,
              active, created_by_id
         FROM client_billing_schedules WHERE id = $1 FOR UPDATE`,
      [scheduleId]
    );
    const s = res.rows[0];
    if (!s || !s.active || s.next_invoice_date > today) return null;

    const window = billingWindow(s.next_invoice_date, s.cycle, s.anchor_day);
    const nextDate = nextBillingDate(s.next_invoice_date, s.cycle, s.anchor_day);

    // Already invoiced (e.g. the date was moved back by hand): just move on.
    const done = await client.query(
      `SELECT 1 FROM invoices WHERE auto_schedule_id = $1 AND auto_period_start = $2`,
      [s.id, window.start]
    );
    if (done.rows.length === 0) {
      const invoice = await insertInvoiceWithItems(client, {
        docType: "INVOICE",
        documentNumber: null,
        issueDate: window.start,
        clientId: s.client_id,
        newClient: null,
        dueDate: addDays(window.start, s.days_to_pay),
        notes: `Automatic invoice (${window.label}).`,
        applyVat: s.apply_vat,
        items: [{ description: `${s.description} (${window.label})`, quantity: "1", unitPrice: s.amount }],
        createdById: s.created_by_id,
      });
      await client.query(
        `UPDATE invoices SET auto_schedule_id = $2, auto_period_start = $3 WHERE id = $1`,
        [invoice.id, s.id, window.start]
      );
      await client.query(
        `UPDATE client_billing_schedules SET next_invoice_date = $2, updated_at = now() WHERE id = $1`,
        [s.id, nextDate]
      );
      await logAudit(
        {
          userId: s.created_by_id,
          action: "INVOICE_AUTO_CREATED",
          entity: "invoice",
          entityId: invoice.id,
          amount: invoice.total_amount,
          meta: { scheduleId: s.id, window: window.label, documentNumber: invoice.document_number },
        },
        client
      );
      return invoice.id;
    }
    await client.query(
      `UPDATE client_billing_schedules SET next_invoice_date = $2, updated_at = now() WHERE id = $1`,
      [s.id, nextDate]
    );
    return null;
  });
}

/**
 * Emails and texts an invoice to its client, as its schedule says (or both,
 * for a manual resend), and records each try. Never throws.
 */
export async function deliverInvoice(
  invoiceId: string,
  only?: { email: boolean; sms: boolean }
): Promise<{ email: string; sms: string }> {
  const inv = await queryOne<{
    document_number: string;
    total_amount: string;
    due_date: string | null;
    client_name: string;
    client_phone: string;
    client_email: string | null;
    auto_period_start: string | null;
    cycle: BillingCycle | null;
    anchor_day: number | null;
    send_email: boolean | null;
    send_sms: boolean | null;
  }>(
    `SELECT i.document_number, i.total_amount::text AS total_amount, i.due_date::date::text AS due_date,
            c.name AS client_name, c.phone AS client_phone, c.email AS client_email,
            i.auto_period_start::text AS auto_period_start,
            s.cycle, s.anchor_day, s.send_email, s.send_sms
       FROM invoices i
       JOIN clients c ON c.id = i.client_id
       LEFT JOIN client_billing_schedules s ON s.id = i.auto_schedule_id
      WHERE i.id = $1`,
    [invoiceId]
  );
  if (!inv) return { email: "SKIPPED", sms: "SKIPPED" };
  const items = await query<{ description: string; total: string }>(
    `SELECT description, total::text AS total FROM invoice_items WHERE invoice_id = $1 ORDER BY id`,
    [invoiceId]
  );
  const msg: InvoiceMessageInput = {
    documentNumber: inv.document_number,
    clientName: inv.client_name,
    items,
    totalAmount: inv.total_amount,
    dueDate: inv.due_date ? shortDate(inv.due_date) : null,
    windowLabel:
      inv.auto_period_start && inv.cycle && inv.anchor_day
        ? windowLabel(inv.auto_period_start, billingWindow(inv.auto_period_start, inv.cycle, inv.anchor_day).end)
        : null,
    paymentInstructions: await getPaymentInstructions(),
  };
  const wantEmail = only ? only.email : inv.send_email !== false;
  const wantSms = only ? only.sms : inv.send_sms !== false;

  let email = "SKIPPED";
  if (wantEmail) {
    if (!inv.client_email) {
      await recordDelivery(invoiceId, "EMAIL", "SKIPPED", "The client has no email address.");
    } else if (!mailConfigured()) {
      await recordDelivery(invoiceId, "EMAIL", "SKIPPED", "Email (SMTP) is not set up on the server.");
    } else {
      try {
        await sendMail({ to: inv.client_email, ...invoiceEmail(msg) });
        await recordDelivery(invoiceId, "EMAIL", "SENT", inv.client_email);
        email = "SENT";
      } catch (err) {
        await recordDelivery(invoiceId, "EMAIL", "FAILED", (err as Error).message);
        email = "FAILED";
      }
    }
  }

  let sms = "SKIPPED";
  if (wantSms) {
    if (!tanzaniaMobile(inv.client_phone)) {
      await recordDelivery(invoiceId, "SMS", "SKIPPED", `Not a Tanzanian mobile number: ${inv.client_phone}`);
    } else if (!smsConfigured()) {
      await recordDelivery(invoiceId, "SMS", "SKIPPED", "SMS (Beem) is not set up on the server.");
    } else {
      try {
        await sendSms(inv.client_phone, invoiceSms(msg));
        await recordDelivery(invoiceId, "SMS", "SENT", inv.client_phone);
        sms = "SENT";
      } catch (err) {
        await recordDelivery(invoiceId, "SMS", "FAILED", (err as Error).message);
        sms = "FAILED";
      }
    }
  }
  return { email, sms };
}

/** Daily job: every schedule whose date has come gets its invoice, sent out. */
export async function runAutoInvoicing(now = new Date()) {
  const today = eatToday(now);
  const due = await query<{ id: string }>(
    `SELECT id FROM client_billing_schedules
      WHERE active AND next_invoice_date <= $1
      ORDER BY next_invoice_date`,
    [today]
  );
  const result = { date: today, schedules: due.length, invoices: 0, emailed: 0, texted: 0, errors: 0 };
  const created: string[] = [];

  for (const { id } of due) {
    for (let i = 0; i < MAX_CATCH_UP; i++) {
      let invoiceId: string | null;
      try {
        invoiceId = await invoiceNextWindow(id, today);
      } catch (err) {
        console.error("[auto-invoicing] schedule", id, "failed:", err);
        result.errors += 1;
        break;
      }
      if (!invoiceId) {
        const still = await queryOne<{ due: boolean }>(
          `SELECT active AND next_invoice_date <= $2 AS due FROM client_billing_schedules WHERE id = $1`,
          [id, today]
        );
        if (!still?.due) break;
        continue;
      }
      created.push(invoiceId);
      result.invoices += 1;
      const sent = await deliverInvoice(invoiceId);
      if (sent.email === "SENT") result.emailed += 1;
      if (sent.sms === "SENT") result.texted += 1;
    }
  }

  if (created.length > 0) {
    const admins = await query<{ id: string }>(`SELECT id FROM users WHERE role = 'ADMIN' AND status = 'APPROVED'`);
    for (const a of admins) {
      await notifyOnce({
        userId: a.id,
        kind: "AUTO_INVOICES",
        dedupeKey: `auto-invoices:${today}:${a.id}`,
        payload: {
          title: created.length === 1 ? "1 automatic invoice created" : `${created.length} automatic invoices created`,
          body: `Emailed ${result.emailed}, SMS ${result.texted}. Open Auto Invoicing to send them on WhatsApp.`,
          url: "/billing/auto",
          tag: "auto-invoices",
        },
      }).catch((err) => console.error("[auto-invoicing] notify failed:", err));
    }
  }
  return result;
}
