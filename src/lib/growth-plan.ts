// Growth Plan 2027: settings, fixed content and the planning maths.
// Amounts are planning estimates in millions of TZS (M). Nothing here is
// stored or posted as money: it only drives the what-if calculator.

export type ServiceId = "c24" | "c12" | "perm" | "one";
export type ChannelId = "social" | "community" | "podcast" | "partner" | "cold" | "events";

export interface PlanState {
  mode: "rev" | "pro";
  target: number; // home care, M a month
  cleanT: number; // cleaning, M a month
  cur: number; // revenue today, M a month
  lead: number; // % of reaches that become leads
  close: number; // % of leads that become clients
  stay: number; // average months a client stays
  margin: number; // profit margin %
  dl: number; // deadline month in 2027 (3..12)
  price: Record<ServiceId, number>;
  mix: Record<ServiceId, number>;
  ch: Record<ChannelId, number>;
  staffT: number;
  r24: number;
  r12: number;
  rPerm: number;
  jobs: number;
  sup: number;
  notes: string;
}

export const STORAGE_KEY = "afya-plan-v1";

export const DEFAULT_PLAN: PlanState = {
  mode: "rev",
  target: 30,
  cleanT: 40,
  cur: 6,
  lead: 1,
  close: 10,
  stay: 6,
  margin: 35,
  dl: 6,
  price: { c24: 2, c12: 1, perm: 3, one: 0.75 },
  mix: { c24: 0, c12: 30, perm: 10, one: 14 },
  ch: { social: 35, community: 15, podcast: 10, partner: 15, cold: 15, events: 10 },
  staffT: 100,
  r24: 3,
  r12: 1.5,
  rPerm: 1,
  jobs: 20,
  sup: 8,
  notes: "",
};

/** Saved settings from this browser, merged over the defaults. */
export function loadPlan(): PlanState {
  const base = structuredClone(DEFAULT_PLAN);
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<PlanState>;
    return {
      ...base,
      ...saved,
      price: { ...base.price, ...saved.price },
      mix: { ...base.mix, ...saved.mix },
      ch: { ...base.ch, ...saved.ch },
    };
  } catch {
    return base;
  }
}

export function savePlan(s: PlanState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: settings just aren't remembered */
  }
}

export const SERVICES: { id: ServiceId; name: string; side: "care" | "clean"; once?: boolean }[] = [
  { id: "c24", name: "Home care, 24 hrs", side: "care" },
  { id: "c12", name: "Home care, 12 hrs", side: "care" },
  { id: "perm", name: "Permanent cleaning", side: "clean" },
  { id: "one", name: "One-time cleaning", side: "clean", once: true },
];

export const CHANNELS: { id: ChannelId; name: string; measure: string }[] = [
  { id: "social", name: "Social media campaigns", measure: "Cost per lead, leads per week" },
  { id: "community", name: "Community health education", measure: "People reached, phone numbers collected" },
  { id: "podcast", name: "Podcast and content", measure: "Views and listens, inquiries" },
  { id: "partner", name: "Partnerships and referrals", measure: "Referrals per partner per month" },
  { id: "cold", name: "Cold outreach", measure: "Calls, visits and messages a day, meetings booked" },
  { id: "events", name: "Seminars and concerts", measure: "People attending, contacts collected, follow-up calls" },
];

export const DEADLINES = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => ({
  value: m,
  label: new Date(Date.UTC(2027, m, 0)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }),
}));

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const FOUNDATIONS: { title: string; text: string; kpi: string }[] = [
  { title: "Data analytics and management", text: "One weekly scorecard of reaches, leads, clients, clients lost and revenue.", kpi: "Scorecard filled every Monday" },
  { title: "Strong, quality team", text: "Trained, checked and supervised caregivers and cleaners. Quality is what keeps clients for months.", kpi: "Client satisfaction 9/10 or higher" },
  { title: "Technology", text: "WhatsApp Business auto-replies, a simple CRM for every lead, scheduling, AI for content drafts.", kpi: "First reply to a lead within 15 minutes" },
  { title: "Work environment", text: "Fair pay on time, transport support, recognition. Caregivers who stay keep clients who stay.", kpi: "Staff retention 85%+ a year" },
  { title: "Continuous learning", text: "Monthly training: first aid, safe lifting, dementia and stroke care, infection control, customer care. Weekly refresher on WhatsApp, skills check every quarter.", kpi: "Training hours per staff a month" },
];

export type Impact = "Biggest impact" | "High" | "Medium";

export const RECOMMENDATIONS: { title: string; text: string; impact: Impact }[] = [
  { title: "Make clients stay before chasing more reach", text: "Every month a client stays is a client you don't have to find again. Do a welcome call, a weekly update to the family on WhatsApp and a monthly care review. Moving the average stay from 3 to 6 months halves the reaches you need.", impact: "Biggest impact" },
  { title: "Build hospital and clinic referral partnerships", text: "Patients leaving hospital after a stroke, surgery or a long illness are your best clients. Meet discharge nurses, physiotherapists, palliative care teams and private doctors. Offer a free home assessment for every referral.", impact: "Biggest impact" },
  { title: "Answer every lead fast and follow up", text: "Most lost leads are slow replies. Log every inquiry with its source, reply within 15 minutes, and follow up on day 1, 3 and 7. Raising the close rate from 10% to 15% cuts the reaches you need by a third.", impact: "Biggest impact" },
  { title: "Turn one-time cleaning into monthly contracts", text: "One-time jobs must be won again every month. Offer every one-time client a monthly plan at a small discount; each one that converts cuts the reaches you need.", impact: "High" },
  { title: "Run cold outreach to the people who decide", text: "Each week, list private clinics, pharmacies, physiotherapy centres, churches and mosques, elder groups, HR managers, and estate managers for cleaning. Contact 20 a day with a short script and a one-page price sheet. Track contacts, replies, meetings and clients. Contact only people with a business reason to hear from you, and stop if someone asks.", impact: "High" },
  { title: "Turn seminars and concerts into leads", text: "Give free health talks at churches, mosques, companies and women's groups, and take a stand at concerts with free blood pressure and sugar checks. Collect name, number and \"who at home needs care\", then call everyone within 48 hours.", impact: "High" },
  { title: "Sell clear packages, paid monthly in advance", text: "Named packages (12-hour, 24-hour, 24-hour plus nurse visits, monthly cleaning) with fixed prices on one page. Take payment at the start of the month and a deposit at sign-up.", impact: "High" },
  { title: "Know the profit on every client", text: "For each package, write down the price, staff pay, transport, supervision and supplies. Don't take work below your target margin.", impact: "High" },
  { title: "Make trust visible", text: "Background checks, ID badges, uniforms, training certificates, a written care plan and a contract. Show the family the caregiver's profile before the first day.", impact: "High" },
  { title: "Cross-sell cleaning to care families", text: "Every care client's home needs cleaning. Offer a bundle discount: winning a cleaning job from an existing family costs far less than finding a new one.", impact: "Medium" },
  { title: "Plan content around family questions", text: "Short Swahili videos on real problems: preventing bedsores, caring after a stroke, diabetic meals, lifting safely. Three posts a week, a podcast every two weeks, each ending with your WhatsApp number.", impact: "Medium" },
  { title: "Explore insurers and employers", text: "Ask local insurers which home-care services they will cover, and offer employers an elder-care benefit for staff with ageing parents.", impact: "Medium" },
  { title: "Hire ahead of demand", text: "Keep three to five trained caregivers ready so you never turn a client away or send someone untrained. Hire in step with the roadmap.", impact: "Medium" },
];

export const fmtM = (x: number) => `${(Math.round(x * 10) / 10).toLocaleString("en-US")}M`;
export const fmtN = (x: number) => Math.round(x).toLocaleString("en-US");

export function deadlineLabel(dl: number) {
  return DEADLINES.find((d) => d.value === dl)?.label ?? "";
}

/** Everything the page shows, worked out from the settings. */
export function computePlan(s: PlanState) {
  const k = s.mode === "pro" ? 100 / Math.max(s.margin, 1) : 1;
  const tgt = s.target + s.cleanT;
  const need = tgt * k;
  const careNeed = s.target * k;
  const cleanNeed = s.cleanT * k;

  let rev = 0;
  let careRev = 0;
  let recurring = 0;
  let once = 0;
  for (const sv of SERVICES) {
    const v = s.price[sv.id] * s.mix[sv.id];
    rev += v;
    if (sv.side === "care") careRev += v;
    if (sv.once) once += s.mix[sv.id];
    else recurring += s.mix[sv.id];
  }
  const cleanRev = rev - careRev;
  const clients = recurring + once;
  const conv = (s.lead / 100) * (s.close / 100) || 1e-9;
  const stay = Math.max(s.stay, 1);
  const newSteady = recurring / stay + once;

  // Roadmap: straight line from today to the deadline.
  const dl = Math.min(12, Math.max(3, Math.round(s.dl)));
  const ramp = Array.from({ length: dl }, (_, i) => s.cur + ((need - s.cur) * (i + 1)) / dl);
  const year2027 = ramp.reduce((a, v) => a + v, 0) + (12 - dl) * need;

  // March milestone.
  const avgPrice = clients ? rev / clients : 1;
  const now = s.cur / avgPrice;
  const add = (clients - now) / dl;
  const byMarch = now + add * 2;
  const churnToMarch = (((now + byMarch) / 2) / stay) * 2;
  const grow = Math.max(0, add * 2);
  const toLand = Math.max(0, Math.ceil(grow + churnToMarch));
  const newPerMonthPush = add + (((now + clients) / 2) / stay);

  // Staffing.
  const field =
    s.mix.c24 * s.r24 + s.mix.c12 * s.r12 + s.mix.perm * s.rPerm + s.mix.one / Math.max(s.jobs, 1);
  const office = Math.ceil(field / Math.max(s.sup, 1));
  const staffNeed = Math.ceil(field) + office;
  const revPerStaff = rev / Math.max(s.staffT, 1);
  const staffCapRev = ((s.staffT * s.sup) / (s.sup + 1) / (s.r12 || 1)) * s.price.c12;

  return {
    tgt, need, careNeed, cleanNeed, rev, careRev, cleanRev, clients, conv, newSteady,
    reach: clients / conv,
    leads: clients / (s.close / 100),
    steadyReach: newSteady / conv,
    profit: (rev * s.margin) / 100,
    dl, ramp, year2027,
    now, byMarch, grow, toLand, replace: Math.max(0, toLand - Math.round(grow)),
    perWeekToMarch: toLand / 8.6,
    newPerMonthPush,
    pushReach: newPerMonthPush / conv,
    field, office, staffNeed, revPerStaff, staffCapRev,
    channelTotal: CHANNELS.reduce((a, c) => a + (Number(s.ch[c.id]) || 0), 0),
  };
}

export type PlanResult = ReturnType<typeof computePlan>;

export function planSummary(s: PlanState, r: PlanResult) {
  return [
    "AFYA NYUMBANI HOME CARE LTD · Growth Plan 2027",
    `Deadline: ${deadlineLabel(r.dl)} · ${fmtM(r.need * 12)} a year at full pace`,
    `Target: ${fmtM(s.target)} home care + ${fmtM(s.cleanT)} cleaning = ${fmtM(r.tgt)} TZS ${s.mode === "pro" ? "profit" : "revenue"} a month (revenue needed ${fmtM(r.need)})`,
    `Service mix: ${SERVICES.map((sv) => `${sv.name} ${s.mix[sv.id]} × ${fmtM(s.price[sv.id])}`).join("; ")} = ${fmtM(r.rev)}`,
    `Funnel: ${fmtN(r.reach)} reaches → ${fmtN(r.leads)} leads → ${fmtN(r.clients)} clients (${s.lead}% / ${s.close}%)`,
    `Clients to land before 1 March 2027: ${fmtN(r.toLand)}`,
    `Staff needed: ${fmtN(r.staffNeed)} (plan: ${fmtN(s.staffT)})`,
    `Channels: ${CHANNELS.map((c) => `${c.name} ${s.ch[c.id]}% (${fmtN((r.reach * s.ch[c.id]) / 100)})`).join("; ")}`,
  ].join("\n");
}
