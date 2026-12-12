// Texts and schedule for admin pop-up notifications. Pure functions (no
// database, no sending) so they can be checked on their own; the sending
// lives in admin-alerts.ts.

import { DEFAULT_PLAN, computePlan, fmtM, fmtN, MONTHS } from "./growth-plan";

export interface AlertMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export function newBookingMessage(b: {
  id: string;
  fullName: string;
  serviceType: string;
  sourceLabel: string | null;
}): AlertMessage {
  return {
    title: `New booking: ${b.fullName}`,
    body: `${b.serviceType}${b.sourceLabel ? ` · from ${b.sourceLabel}` : ""}. Reply within 15 minutes.`,
    url: `/bookings/${b.id}`,
    tag: `booking-${b.id}`,
  };
}

export function newLeadMessage(l: {
  id: string;
  name: string;
  organization: string | null;
  business: string;
}): AlertMessage {
  const side = l.business === "AN_GROUP" ? "AN Group" : l.business === "AFYA_NYUMBANI" ? "home care" : "both businesses";
  return {
    title: `New lead: ${l.name}`,
    body: `${l.organization ? `${l.organization} · ` : ""}${side}. Make the first contact today.`,
    url: "/marketing/leads",
    tag: `lead-${l.id}`,
  };
}

export function leadFollowUpsMessage(due: { name: string; overdue: boolean }[]): AlertMessage | null {
  if (due.length === 0) return null;
  const overdue = due.filter((d) => d.overdue).length;
  const names = due.slice(0, 3).map((d) => d.name).join(", ");
  const more = due.length > 3 ? ` and ${due.length - 3} more` : "";
  return {
    title: due.length === 1 ? "1 lead to follow up today" : `${due.length} leads to follow up today`,
    body: `${names}${more}${overdue ? ` (${overdue} overdue)` : ""}. Call, visit or WhatsApp, then record it.`,
    url: "/follow-ups",
    tag: "lead-follow-up",
  };
}

/** Days from `from` to `to`, both "YYYY-MM-DD" (Dar es Salaam dates). */
function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const MARCH_TARGET = "2027-03-01";
const MARCH_COUNTDOWN = [60, 30, 14, 7, 3, 1];
const DEADLINE_COUNTDOWN = [90, 60, 30, 14, 7, 1];

/**
 * The growth plan reminders for one Dar es Salaam date. Numbers come from the
 * default plan (the server can't see settings changed in someone's browser).
 */
export function growthPlanReminders(today: string): (AlertMessage & { key: string })[] {
  const plan = computePlan(DEFAULT_PLAN);
  const deadline = `2027-${String(plan.dl).padStart(2, "0")}-${new Date(Date.UTC(2027, plan.dl, 0)).getUTCDate()}`;
  const deadlineText = new Date(`${deadline}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  const out: (AlertMessage & { key: string })[] = [];
  const d = new Date(`${today}T00:00:00Z`);
  const url = "/growth-plan";

  if (today > deadline) return out;

  if (d.getUTCDay() === 1) {
    out.push({
      key: "weekly",
      title: "Weekly scorecard",
      body: "Fill in last week's reaches, leads, new clients, clients lost and revenue, and check them against the Growth Plan.",
      url,
      tag: "growth-weekly",
    });
  }

  const tomorrow = new Date(d.getTime() + 86_400_000);
  if (tomorrow.getUTCDate() === 1) {
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth(); // 0-based
    const idx = year === 2027 ? month : -1;
    const target = idx >= 0 && idx < plan.ramp.length ? plan.ramp[idx] : null;
    out.push({
      key: "month-end",
      title: `Month end: ${MONTHS[month]} check`,
      body: target
        ? `Compare ${MONTHS[month]}'s revenue with the roadmap: ${fmtM(target)} a month is the plan's target.`
        : year === 2026
          ? `The roadmap starts in January: aim for ${fmtM(plan.ramp[0])} a month by the end of January.`
          : "Compare this month's revenue with the Growth Plan roadmap.",
      url,
      tag: "growth-month-end",
    });
  }

  const toMarch = daysBetween(today, MARCH_TARGET);
  if (MARCH_COUNTDOWN.includes(toMarch)) {
    out.push({
      key: `march-${toMarch}`,
      title: `${toMarch} day${toMarch === 1 ? "" : "s"} to 1 March`,
      body: `The plan needs ${fmtN(plan.toLand)} new clients landed before 1 March 2027. How many have you landed so far?`,
      url,
      tag: "growth-march",
    });
  }

  const toDeadline = daysBetween(today, deadline);
  if (DEADLINE_COUNTDOWN.includes(toDeadline)) {
    out.push({
      key: `deadline-${toDeadline}`,
      title: `${toDeadline} day${toDeadline === 1 ? "" : "s"} to the ${deadlineText} deadline`,
      body: `Target: ${fmtM(plan.need)} a month (${fmtM(DEFAULT_PLAN.target)} home care + ${fmtM(DEFAULT_PLAN.cleanT)} cleaning).`,
      url,
      tag: "growth-deadline",
    });
  }

  return out;
}
