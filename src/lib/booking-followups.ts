import "server-only";
import { query } from "./db";
import { notifyOnce } from "./push";
import { listCallToday, type CallItem } from "./repo/marketing-workspace";
import { eatDate } from "./visit-reminders";

export interface FollowUpReminderResult {
  date: string;
  due: number;
  overdue: number;
  admins: number;
  marketing: number;
  sent: number;
  skippedAlreadySent: number;
  devicesReached: number;
}

function message(items: CallItem[]): { title: string; body: string } {
  const overdue = items.filter((i) => i.overdue).length;
  const names = items.slice(0, 3).map((i) => i.name);
  const more = items.length > 3 ? ` and ${items.length - 3} more` : "";
  const late = overdue > 0 ? ` (${overdue} overdue)` : "";
  return {
    title: items.length === 1 ? "1 person to follow up today" : `${items.length} people to follow up today`,
    body: `${names.join(", ")}${more}${late}. Call or send a WhatsApp, then record it in Clients & Follow-ups.`,
  };
}

/**
 * Morning reminder to every approved Admin (leads and bookings) and to the
 * Marketing Officer (leads): who to contact today or is already overdue.
 * Sent at most once a day each.
 */
export async function runFollowUpReminders(now = new Date()): Promise<FollowUpReminderResult> {
  const today = eatDate(0, now);
  const [all, leadsOnly] = await Promise.all([listCallToday(true, null), listCallToday(false, null)]);
  const result: FollowUpReminderResult = {
    date: today,
    due: all.length,
    overdue: all.filter((i) => i.overdue).length,
    admins: 0,
    marketing: 0,
    sent: 0,
    skippedAlreadySent: 0,
    devicesReached: 0,
  };
  if (all.length === 0) return result;

  const recipients = await query<{ id: string; is_admin: boolean }>(
    `SELECT u.id, u.role = 'ADMIN' AS is_admin FROM users u
       LEFT JOIN staff s ON s.user_id = u.id
      WHERE u.status = 'APPROVED'
        AND (u.role = 'ADMIN' OR (s.profession = 'MARKETING' AND s.employment_status = 'ACTIVE'))`
  );
  for (const r of recipients) {
    const items = r.is_admin ? all : leadsOnly;
    if (r.is_admin) result.admins += 1;
    else result.marketing += 1;
    if (items.length === 0) continue;
    const delivered = await notifyOnce({
      userId: r.id,
      kind: "BOOKING_FOLLOW_UP",
      dedupeKey: `followup:${today}:${r.id}`,
      payload: { ...message(items), url: "/follow-ups", tag: "booking-follow-up" },
    });
    if (delivered === null) result.skippedAlreadySent += 1;
    else {
      result.sent += 1;
      result.devicesReached += delivered;
    }
  }
  return result;
}
