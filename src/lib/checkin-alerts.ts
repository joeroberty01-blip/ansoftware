import "server-only";
import { query } from "./db";
import { notifyOnce } from "./push";
import { listStaffWithoutCheckIn } from "./repo/attendance";
import { eatDate } from "./visit-reminders";

export interface MissingCheckInResult {
  date: string;
  missing: number;
  admins: number;
  sent: number;
  skippedAlreadySent: number;
  devicesReached: number;
}

/** Morning alert to Admins: field staff who have not checked in yet today. Once a day each. */
export async function runMissingCheckInAlert(now = new Date()): Promise<MissingCheckInResult> {
  const today = eatDate(0, now);
  const missing = await listStaffWithoutCheckIn(today);
  const result: MissingCheckInResult = { date: today, missing: missing.length, admins: 0, sent: 0, skippedAlreadySent: 0, devicesReached: 0 };
  if (missing.length === 0) return result;

  const names = missing.map((m) => m.full_name);
  const shown = names.slice(0, 5).join(", ") + (names.length > 5 ? ` and ${names.length - 5} more` : "");
  const admins = await query<{ id: string }>(`SELECT id FROM users WHERE role = 'ADMIN' AND status = 'APPROVED'`);
  result.admins = admins.length;
  for (const a of admins) {
    const delivered = await notifyOnce({
      userId: a.id,
      kind: "CHECK_IN_MISSING",
      dedupeKey: `checkin-missing:${today}:${a.id}`,
      payload: {
        title: missing.length === 1 ? "1 staff member hasn't checked in" : `${missing.length} staff haven't checked in`,
        body: `${shown}. Open Attendance to see who is on duty.`,
        url: "/attendance",
        tag: "check-in-missing",
      },
    });
    if (delivered === null) result.skippedAlreadySent += 1;
    else {
      result.sent += 1;
      result.devicesReached += delivered;
    }
  }
  return result;
}
