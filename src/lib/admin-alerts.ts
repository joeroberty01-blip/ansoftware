import "server-only";
import { query } from "./db";
import { notifyOnce } from "./push";
import { eatDate } from "./visit-reminders";
import { EAT_TODAY_SQL } from "./repo/bookings";
import { BOOKING_SOURCE_LABELS, type BookingSource } from "./validation/bookings";
import {
  growthPlanReminders,
  leadFollowUpsMessage,
  newBookingMessage,
  newLeadMessage,
  type AlertMessage,
} from "./admin-alert-messages";

/** Approved admins, leaving out whoever caused the alert. */
async function adminIds(exceptUserId?: string | null): Promise<string[]> {
  const rows = await query<{ id: string }>(
    `SELECT id FROM users WHERE role = 'ADMIN' AND status = 'APPROVED'`
  );
  return rows.map((r) => r.id).filter((id) => id !== exceptUserId);
}

async function sendToAdmins(
  kind: string,
  keyPrefix: string,
  msg: AlertMessage,
  exceptUserId?: string | null
): Promise<{ admins: number; sent: number; devicesReached: number }> {
  const ids = await adminIds(exceptUserId);
  let sent = 0;
  let devicesReached = 0;
  for (const id of ids) {
    const delivered = await notifyOnce({
      userId: id,
      kind,
      dedupeKey: `${keyPrefix}:${id}`,
      payload: { title: msg.title, body: msg.body, url: msg.url, tag: msg.tag },
    });
    if (delivered !== null) {
      sent += 1;
      devicesReached += delivered;
    }
  }
  return { admins: ids.length, sent, devicesReached };
}

/** Never let a notification problem break the save that triggered it. */
async function safely(label: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    console.error(`[alerts] ${label} failed:`, err);
  }
}

export function alertNewBooking(
  b: { id: string; full_name: string; service_type: string; source: string | null },
  createdById: string | null
) {
  const sourceLabel = b.source ? (BOOKING_SOURCE_LABELS[b.source as BookingSource] ?? b.source) : null;
  return safely("new booking", () =>
    sendToAdmins(
      "NEW_BOOKING",
      `booking-new:${b.id}`,
      newBookingMessage({ id: b.id, fullName: b.full_name, serviceType: b.service_type, sourceLabel }),
      createdById
    )
  );
}

export function alertNewLead(
  l: { id: string; name: string; organization?: string | null; business: string },
  createdById: string
) {
  return safely("new lead", () =>
    sendToAdmins(
      "NEW_LEAD",
      `lead-new:${l.id}`,
      newLeadMessage({ id: l.id, name: l.name, organization: l.organization ?? null, business: l.business }),
      createdById
    )
  );
}

/**
 * Daily 09:00 EAT: marketing leads whose follow-up date is today or past
 * (bookings have their own reminder), and the growth plan reminders.
 */
export async function runAdminDailyReminders(now = new Date()) {
  const today = eatDate(0, now);
  const result = {
    date: today,
    leadFollowUps: 0,
    growthReminders: [] as string[],
    sent: 0,
    devicesReached: 0,
  };

  const due = await query<{ name: string; overdue: boolean }>(
    `SELECT name, next_follow_up < ${EAT_TODAY_SQL} AS overdue
       FROM marketing_leads
      WHERE status NOT IN ('CONVERTED', 'NOT_INTERESTED') AND next_follow_up <= ${EAT_TODAY_SQL}
      ORDER BY next_follow_up ASC`
  );
  result.leadFollowUps = due.length;
  const leadMsg = leadFollowUpsMessage(due);
  if (leadMsg) {
    const r = await sendToAdmins("LEAD_FOLLOW_UP", `lead-followup:${today}`, leadMsg);
    result.sent += r.sent;
    result.devicesReached += r.devicesReached;
  }

  for (const msg of growthPlanReminders(today)) {
    result.growthReminders.push(msg.key);
    const r = await sendToAdmins("GROWTH_PLAN", `growth:${msg.key}:${today}`, msg);
    result.sent += r.sent;
    result.devicesReached += r.devicesReached;
  }
  return result;
}
