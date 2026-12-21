// Billing windows for automatic client invoices. Pure date maths on
// "YYYY-MM-DD" strings, safe on the server and in the browser.

export const BILLING_CYCLES = ["WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY"] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const BILLING_CYCLE_LABELS: Record<BillingCycle, string> = {
  WEEKLY: "Every week",
  BIWEEKLY: "Every 2 weeks",
  MONTHLY: "Every month",
  QUARTERLY: "Every 3 months",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parse(s: string) {
  return new Date(`${s}T00:00:00Z`);
}
function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}
export function addDays(date: string, days: number): string {
  return iso(new Date(parse(date).getTime() + days * 86_400_000));
}

/**
 * The date one window after `date`. Monthly and quarterly keep the client's
 * billing day (`anchorDay`, e.g. the 31st), moved to the month's last day
 * when that month is shorter, so it never drifts.
 */
export function nextBillingDate(date: string, cycle: BillingCycle, anchorDay: number): string {
  if (cycle === "WEEKLY") return addDays(date, 7);
  if (cycle === "BIWEEKLY") return addDays(date, 14);
  const d = parse(date);
  const months = cycle === "MONTHLY" ? 1 : 3;
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m, Math.min(anchorDay, lastDay))));
}

/** The window an invoice dated `start` covers: up to the day before the next one. */
export function billingWindow(start: string, cycle: BillingCycle, anchorDay: number) {
  const end = addDays(nextBillingDate(start, cycle, anchorDay), -1);
  return { start, end, label: windowLabel(start, end) };
}

/** "1 – 31 Dec 2026", "28 Dec 2026 – 3 Jan 2027". */
export function windowLabel(start: string, end: string): string {
  const a = parse(start);
  const b = parse(end);
  const day = (d: Date) => d.getUTCDate();
  const mon = (d: Date) => MONTHS[d.getUTCMonth()];
  if (a.getUTCFullYear() !== b.getUTCFullYear()) {
    return `${day(a)} ${mon(a)} ${a.getUTCFullYear()} – ${day(b)} ${mon(b)} ${b.getUTCFullYear()}`;
  }
  if (a.getUTCMonth() !== b.getUTCMonth()) {
    return `${day(a)} ${mon(a)} – ${day(b)} ${mon(b)} ${b.getUTCFullYear()}`;
  }
  return `${day(a)} – ${day(b)} ${mon(b)} ${b.getUTCFullYear()}`;
}

/** "7 Jan 2027". */
export function shortDate(date: string): string {
  const d = parse(date);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
