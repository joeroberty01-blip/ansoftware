// Reporting periods for work reports. Pure date maths on "YYYY-MM-DD" strings
// (Dar es Salaam dates), safe to use on the server and in the browser.
//
// Week: Monday to Sunday. Term: half a year (Term 1 Jan–Jun, Term 2 Jul–Dec).

export const PERIOD_TYPES = ["WEEK", "MONTH", "QUARTER", "TERM", "YEAR"] as const;
export type PeriodType = (typeof PERIOD_TYPES)[number];

export const PERIOD_TYPE_LABELS: Record<PeriodType, string> = {
  WEEK: "Weekly",
  MONTH: "Monthly",
  QUARTER: "Quarterly",
  TERM: "Term (6 months)",
  YEAR: "Annual",
};

export interface Period {
  type: PeriodType;
  start: string;
  end: string;
  label: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}
function utc(y: number, m: number, day: number) {
  return new Date(Date.UTC(y, m, day));
}
function parse(s: string) {
  return new Date(`${s}T00:00:00Z`);
}
function short(d: Date) {
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** Today in Dar es Salaam (UTC+3, no daylight saving). */
export function eatToday(now = new Date()): string {
  return iso(new Date(now.getTime() + 3 * 60 * 60 * 1000));
}

/** The period of this type that contains the date. */
export function periodContaining(type: PeriodType, date: string): Period {
  const d = parse(date);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  let start: Date;
  let end: Date;
  let label: string;
  switch (type) {
    case "WEEK": {
      const back = (d.getUTCDay() + 6) % 7; // days since Monday
      start = utc(y, m, d.getUTCDate() - back);
      end = utc(y, m, d.getUTCDate() - back + 6);
      label = `Week of ${short(start)} – ${short(end)} ${end.getUTCFullYear()}`;
      break;
    }
    case "MONTH":
      start = utc(y, m, 1);
      end = utc(y, m + 1, 0);
      label = `${MONTHS[m]} ${y}`;
      break;
    case "QUARTER": {
      const q = Math.floor(m / 3);
      start = utc(y, q * 3, 1);
      end = utc(y, q * 3 + 3, 0);
      label = `Q${q + 1} ${y} (${MONTHS[q * 3]}–${MONTHS[q * 3 + 2]})`;
      break;
    }
    case "TERM": {
      const t = m < 6 ? 0 : 1;
      start = utc(y, t * 6, 1);
      end = utc(y, t * 6 + 6, 0);
      label = `Term ${t + 1} ${y} (${t === 0 ? "Jan–Jun" : "Jul–Dec"})`;
      break;
    }
    case "YEAR":
      start = utc(y, 0, 1);
      end = utc(y, 12, 0);
      label = `Year ${y}`;
      break;
  }
  return { type, start: iso(start), end: iso(end), label };
}

/** The current period and the ones before it, newest first. */
export function recentPeriods(type: PeriodType, today: string, count = 6): Period[] {
  const out: Period[] = [];
  let p = periodContaining(type, today);
  for (let i = 0; i < count; i++) {
    out.push(p);
    const dayBefore = iso(new Date(parse(p.start).getTime() - 86_400_000));
    p = periodContaining(type, dayBefore);
  }
  return out;
}

/** A period from its start date, or null when the date doesn't start one of this type. */
export function periodFromStart(type: PeriodType, start: string): Period | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(parse(start).getTime())) return null;
  const p = periodContaining(type, start);
  return p.start === start ? p : null;
}
