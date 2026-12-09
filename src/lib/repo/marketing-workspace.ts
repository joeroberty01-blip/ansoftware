import { query, queryOne, withTransaction } from "../db";

/*
 * The Marketing Officer's workspace: strategy recommendations for the Admins,
 * a leads tracker, and a visit summary that carries no patient details.
 * Nothing here is deleted: strategies are withdrawn or rejected, leads are
 * marked Not interested.
 */

export const BUSINESSES = ["AFYA_NYUMBANI", "AN_GROUP", "BOTH"] as const;
export const STRATEGY_CATEGORIES = [
  "SOCIAL_MEDIA",
  "CONTENT",
  "ADVERTISING",
  "PARTNERSHIPS",
  "EVENTS",
  "PRICING",
  "REFERRALS",
  "TENDERS",
  "OTHER",
] as const;
export const STRATEGY_PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export const STRATEGY_STATUSES = ["SUBMITTED", "UNDER_REVIEW", "APPROVED", "REJECTED", "DONE", "WITHDRAWN"] as const;
/** Statuses an Admin sets when reviewing. */
export const STRATEGY_REVIEW_STATUSES = ["UNDER_REVIEW", "APPROVED", "REJECTED", "DONE"] as const;
export const LEAD_SOURCES = [
  "FACEBOOK",
  "INSTAGRAM",
  "WHATSAPP",
  "TIKTOK",
  "WEBSITE",
  "REFERRAL",
  "WALK_IN",
  "PHONE_CALL",
  "EVENT",
  "FIELD_VISIT",
  "OTHER",
] as const;
export const LEAD_STATUSES = ["NEW", "CONTACTED", "INTERESTED", "CONVERTED", "NOT_INTERESTED"] as const;
export const FOLLOW_UP_METHODS = ["CALL", "WHATSAPP", "SMS", "VISIT", "MEETING", "EMAIL", "OTHER"] as const;

// ---------------- Strategies ----------------

export interface StrategyRow {
  id: string;
  title: string;
  business: (typeof BUSINESSES)[number];
  category: (typeof STRATEGY_CATEGORIES)[number];
  details: string;
  expected_result: string | null;
  estimated_budget: string | null;
  priority: (typeof STRATEGY_PRIORITIES)[number];
  status: (typeof STRATEGY_STATUSES)[number];
  admin_response: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_by_id: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface StrategyInput {
  title: string;
  business: StrategyRow["business"];
  category: StrategyRow["category"];
  details: string;
  expectedResult: string | null;
  estimatedBudget: string | null;
  priority: StrategyRow["priority"];
}

const STRATEGY_SELECT = `
  SELECT s.*, c.full_name AS created_by_name, r.full_name AS reviewed_by_name
    FROM marketing_strategies s
    JOIN users c ON c.id = s.created_by_id
    LEFT JOIN users r ON r.id = s.reviewed_by_id`;

/** New ones first for the Admins to act on, then the rest, newest first. */
export async function listStrategies(): Promise<StrategyRow[]> {
  return query<StrategyRow>(
    `${STRATEGY_SELECT}
     ORDER BY CASE s.status WHEN 'SUBMITTED' THEN 0 WHEN 'UNDER_REVIEW' THEN 1 WHEN 'APPROVED' THEN 2 ELSE 3 END,
              s.created_at DESC`
  );
}

export async function getStrategy(id: string): Promise<StrategyRow | null> {
  return queryOne<StrategyRow>(`${STRATEGY_SELECT} WHERE s.id = $1`, [id]);
}

export async function createStrategy(input: StrategyInput, userId: string): Promise<string> {
  const row = await queryOne<{ id: string }>(
    `INSERT INTO marketing_strategies
       (title, business, category, details, expected_result, estimated_budget, priority, created_by_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [
      input.title,
      input.business,
      input.category,
      input.details,
      input.expectedResult,
      input.estimatedBudget,
      input.priority,
      userId,
    ]
  );
  if (!row) throw new Error("Could not save the strategy");
  return row.id;
}

/** The author edits a strategy only while no Admin has started on it. */
export async function updateStrategyContent(id: string, input: StrategyInput): Promise<boolean> {
  const rows = await query(
    `UPDATE marketing_strategies
        SET title = $2, business = $3, category = $4, details = $5, expected_result = $6,
            estimated_budget = $7, priority = $8, updated_at = now()
      WHERE id = $1 AND status = 'SUBMITTED'
      RETURNING id`,
    [
      id,
      input.title,
      input.business,
      input.category,
      input.details,
      input.expectedResult,
      input.estimatedBudget,
      input.priority,
    ]
  );
  return rows.length === 1;
}

export async function withdrawStrategy(id: string): Promise<boolean> {
  const rows = await query(
    `UPDATE marketing_strategies SET status = 'WITHDRAWN', updated_at = now()
      WHERE id = $1 AND status IN ('SUBMITTED', 'UNDER_REVIEW') RETURNING id`,
    [id]
  );
  return rows.length === 1;
}

export async function reviewStrategy(
  id: string,
  status: (typeof STRATEGY_REVIEW_STATUSES)[number],
  response: string | null,
  adminId: string
): Promise<boolean> {
  const rows = await query(
    `UPDATE marketing_strategies
        SET status = $2, admin_response = $3, reviewed_by_id = $4, reviewed_at = now(), updated_at = now()
      WHERE id = $1 AND status <> 'WITHDRAWN' RETURNING id`,
    [id, status, response, adminId]
  );
  return rows.length === 1;
}

export async function countNewStrategies(): Promise<number> {
  const row = await queryOne<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM marketing_strategies WHERE status = 'SUBMITTED'`
  );
  return Number(row?.n ?? 0);
}

// ---------------- Leads ----------------

export interface LeadRow {
  id: string;
  name: string;
  organization: string | null;
  phone: string | null;
  email: string | null;
  location: string | null;
  business: (typeof BUSINESSES)[number];
  interest: string | null;
  source: (typeof LEAD_SOURCES)[number];
  status: (typeof LEAD_STATUSES)[number];
  next_follow_up: string | null;
  last_contact: string | null;
  notes: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  converted_at: string | null;
  converted_patient_id: string | null;
  converted_patient_label: string | null;
  converted_an_client_id: string | null;
  converted_an_client_name: string | null;
  converted_booking_id: string | null;
  follow_up_count: number;
}

export interface LeadInput {
  name: string;
  organization: string | null;
  phone: string | null;
  email: string | null;
  location: string | null;
  business: LeadRow["business"];
  interest: string | null;
  source: LeadRow["source"];
  status: LeadRow["status"];
  nextFollowUp: string | null;
  lastContact: string | null;
  notes: string | null;
}

const LEAD_COLUMNS: [keyof LeadInput, string][] = [
  ["name", "name"],
  ["organization", "organization"],
  ["phone", "phone"],
  ["email", "email"],
  ["location", "location"],
  ["business", "business"],
  ["interest", "interest"],
  ["source", "source"],
  ["status", "status"],
  ["nextFollowUp", "next_follow_up"],
  ["lastContact", "last_contact"],
  ["notes", "notes"],
];

const LEAD_SELECT = `
  SELECT l.*, u.full_name AS created_by_name,
         p.patient_number || ' · ' || p.full_name AS converted_patient_label,
         c.name AS converted_an_client_name,
         (SELECT COUNT(*)::int FROM marketing_lead_followups f WHERE f.lead_id = l.id) AS follow_up_count
    FROM marketing_leads l
    JOIN users u ON u.id = l.created_by_id
    LEFT JOIN patients p ON p.id = l.converted_patient_id
    LEFT JOIN an_clients c ON c.id = l.converted_an_client_id`;

/**
 * Open leads first, by nearest follow-up; closed ones after, newest first.
 * With a business, only that business's leads plus those for both.
 */
export async function listLeads(business: "AFYA_NYUMBANI" | "AN_GROUP" | null = null): Promise<LeadRow[]> {
  return query<LeadRow>(
    `${LEAD_SELECT}
      WHERE ($1::text IS NULL OR l.business IN ($1, 'BOTH'))
      ORDER BY (l.status IN ('CONVERTED', 'NOT_INTERESTED')),
               l.next_follow_up ASC NULLS LAST,
               l.updated_at DESC`,
    [business]
  );
}

export async function getLead(id: string): Promise<LeadRow | null> {
  return queryOne<LeadRow>(`${LEAD_SELECT} WHERE l.id = $1`, [id]);
}

export async function getLeadStatus(id: string): Promise<LeadRow["status"] | null> {
  const row = await queryOne<{ status: LeadRow["status"] }>(`SELECT status FROM marketing_leads WHERE id = $1`, [id]);
  return row?.status ?? null;
}

export async function createLead(input: LeadInput, userId: string): Promise<string> {
  const cols = LEAD_COLUMNS.map(([, c]) => c);
  const row = await queryOne<{ id: string }>(
    `INSERT INTO marketing_leads (${cols.join(", ")}, created_by_id)
     VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}, $${cols.length + 1}) RETURNING id`,
    [...LEAD_COLUMNS.map(([k]) => input[k]), userId]
  );
  if (!row) throw new Error("Could not save the lead");
  return row.id;
}

export async function updateLead(id: string, input: LeadInput): Promise<boolean> {
  const rows = await query(
    `UPDATE marketing_leads SET ${LEAD_COLUMNS.map(([, c], i) => `${c} = $${i + 2}`).join(", ")}, updated_at = now()
      WHERE id = $1 RETURNING id`,
    [id, ...LEAD_COLUMNS.map(([k]) => input[k])]
  );
  return rows.length === 1;
}

// ---------------- Follow-up log and conversion ----------------

export interface FollowUpRow {
  id: string;
  contacted_on: string;
  method: (typeof FOLLOW_UP_METHODS)[number];
  outcome: string;
  status_after: LeadRow["status"] | null;
  next_follow_up: string | null;
  created_by_name: string;
  created_at: string;
}

export async function listLeadFollowUps(leadId: string): Promise<FollowUpRow[]> {
  return query<FollowUpRow>(
    `SELECT f.id, f.contacted_on, f.method, f.outcome, f.status_after, f.next_follow_up,
            u.full_name AS created_by_name, f.created_at
       FROM marketing_lead_followups f
       JOIN users u ON u.id = f.created_by_id
      WHERE f.lead_id = $1
      ORDER BY f.contacted_on DESC, f.created_at DESC`,
    [leadId]
  );
}

export interface FollowUpInput {
  contactedOn: string;
  method: FollowUpRow["method"];
  outcome: string;
  status: "NEW" | "CONTACTED" | "INTERESTED" | "NOT_INTERESTED" | null;
  nextFollowUp: string | null;
}

/**
 * Records one contact with a lead and moves the lead along: last contact,
 * next follow-up, and status (a New lead becomes Contacted by default).
 */
export async function addLeadFollowUp(leadId: string, input: FollowUpInput, userId: string): Promise<string> {
  return withTransaction(async (c) => {
    const lead = await c.query<{ status: string }>(`SELECT status FROM marketing_leads WHERE id = $1 FOR UPDATE`, [leadId]);
    const current = lead.rows[0]?.status;
    if (!current) throw new Error("Lead not found");
    const next = current === "CONVERTED" ? "CONVERTED" : input.status ?? (current === "NEW" ? "CONTACTED" : current);
    const ins = await c.query<{ id: string }>(
      `INSERT INTO marketing_lead_followups (lead_id, contacted_on, method, outcome, status_after, next_follow_up, created_by_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [leadId, input.contactedOn, input.method, input.outcome, next, input.nextFollowUp, userId]
    );
    await c.query(
      `UPDATE marketing_leads
          SET last_contact = GREATEST(COALESCE(last_contact, $2::date), $2::date),
              next_follow_up = $3, status = $4, updated_at = now()
        WHERE id = $1`,
      [leadId, input.contactedOn, input.nextFollowUp, next]
    );
    return ins.rows[0].id;
  });
}

/** Marks the lead as the given patient: it "became a client" of home care. */
export async function convertLeadToPatient(leadId: string, patientId: string): Promise<boolean> {
  const rows = await query(
    `UPDATE marketing_leads
        SET status = 'CONVERTED', converted_patient_id = $2, converted_at = COALESCE(converted_at, now()),
            next_follow_up = NULL, updated_at = now()
      WHERE id = $1 AND EXISTS (SELECT 1 FROM patients WHERE id = $2) RETURNING id`,
    [leadId, patientId]
  );
  return rows.length === 1;
}

/** Marks the lead as an existing AN Group client. */
export async function convertLeadToAnClient(leadId: string, anClientId: string): Promise<boolean> {
  const rows = await query(
    `UPDATE marketing_leads
        SET status = 'CONVERTED', converted_an_client_id = $2, converted_at = COALESCE(converted_at, now()),
            next_follow_up = NULL, updated_at = now()
      WHERE id = $1 AND EXISTS (SELECT 1 FROM an_clients WHERE id = $2) RETURNING id`,
    [leadId, anClientId]
  );
  return rows.length === 1;
}

/** Adds the lead to AN Group's cleaning clients and links them, in one go. */
export async function createAnClientFromLead(
  leadId: string,
  clientType: "HOME" | "OFFICE" | "COMPANY" | "INSTITUTION" | "OTHER",
  userId: string
): Promise<string | null> {
  return withTransaction(async (c) => {
    const r = await c.query<LeadRow>(`SELECT * FROM marketing_leads WHERE id = $1 FOR UPDATE`, [leadId]);
    const l = r.rows[0];
    if (!l) return null;
    const org = l.organization?.trim();
    const ins = await c.query<{ id: string }>(
      `INSERT INTO an_clients (name, client_type, contact_person, phone, email, location, services, status, notes, created_by_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE', $8, $9) RETURNING id`,
      [org || l.name, clientType, org ? l.name : null, l.phone, l.email, l.location, l.interest, "Added from a follow-up lead.", userId]
    );
    const id = ins.rows[0].id;
    await c.query(
      `UPDATE marketing_leads
          SET status = 'CONVERTED', converted_an_client_id = $2, converted_at = COALESCE(converted_at, now()),
              next_follow_up = NULL, updated_at = now()
        WHERE id = $1`,
      [leadId, id]
    );
    return id;
  });
}

/** Patients and AN Group clients a lead can be linked to (names only). */
export async function listLeadLinkOptions(): Promise<{
  patients: { id: string; label: string }[];
  anClients: { id: string; label: string }[];
}> {
  const [patients, anClients] = await Promise.all([
    query<{ id: string; label: string }>(
      `SELECT id, patient_number || ' · ' || full_name AS label FROM patients ORDER BY created_at DESC`
    ),
    query<{ id: string; label: string }>(`SELECT id, name AS label FROM an_clients ORDER BY name`),
  ]);
  return { patients, anClients };
}

// ---------------- Lead → booking, duplicates, call list, sources ----------------

const LEAD_TO_BOOKING_SOURCE: Record<string, string> = {
  FACEBOOK: "SOCIAL",
  INSTAGRAM: "SOCIAL",
  TIKTOK: "SOCIAL",
  WHATSAPP: "SOCIAL",
  WEBSITE: "WEBSITE",
  REFERRAL: "CLIENT_REFERRAL",
  EVENT: "COMMUNITY",
  FIELD_VISIT: "COMMUNITY",
};

/**
 * Turns a home-care lead into a booking (service request) and links them.
 * Returns the booking id, the existing one if this lead already has one, or
 * null when the lead is missing or has no phone number.
 */
export async function createBookingFromLead(leadId: string, userId: string): Promise<{ id: string; created: boolean } | null> {
  return withTransaction(async (c) => {
    const r = await c.query<LeadRow>(`SELECT * FROM marketing_leads WHERE id = $1 FOR UPDATE`, [leadId]);
    const l = r.rows[0];
    if (!l || !l.phone) return null;
    if (l.converted_booking_id) return { id: l.converted_booking_id, created: false };
    const notes = [l.notes, l.location ? `Location: ${l.location}` : null, `From lead added on ${String(l.created_at).slice(0, 10)}.`]
      .filter(Boolean)
      .join("\n");
    const b = await c.query<{ id: string }>(
      `INSERT INTO bookings (full_name, phone, service_type, notes, created_by_id, source, source_detail, next_follow_up_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::date, (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date))
       RETURNING id`,
      [
        l.name,
        l.phone,
        l.interest || "Home care",
        notes,
        userId,
        LEAD_TO_BOOKING_SOURCE[l.source] ?? "OTHER",
        `Lead: ${l.source.replace(/_/g, " ").toLowerCase()}`,
        l.next_follow_up,
      ]
    );
    const id = b.rows[0].id;
    await c.query(
      `UPDATE marketing_leads SET converted_booking_id = $2,
              status = CASE WHEN status IN ('NEW', 'CONTACTED') THEN 'INTERESTED' ELSE status END,
              updated_at = now()
        WHERE id = $1`,
      [leadId, id]
    );
    return { id, created: true };
  });
}

/** A booking became a patient: the lead it came from did too. */
export async function convertLeadsOfBooking(bookingId: string, patientId: string): Promise<string[]> {
  const rows = await query<{ id: string }>(
    `UPDATE marketing_leads
        SET status = 'CONVERTED', converted_patient_id = $2, converted_at = COALESCE(converted_at, now()),
            next_follow_up = NULL, updated_at = now()
      WHERE converted_booking_id = $1 AND status <> 'CONVERTED' RETURNING id`,
    [bookingId, patientId]
  );
  return rows.map((r) => r.id);
}

export interface PhoneMatch {
  kind: "lead" | "booking" | "patient" | "an_client";
  id: string;
  label: string;
  detail: string;
}

/** Last 9 digits: "0712 345 678", "+255712345678" and "712345678" all match. */
export function phoneKey(phone: string): string | null {
  const d = phone.replace(/\D/g, "");
  return d.length >= 9 ? d.slice(-9) : null;
}

/** Everyone already on file with this phone number. */
export async function findPhoneMatches(phone: string, excludeLeadId: string | null = null): Promise<PhoneMatch[]> {
  const key = phoneKey(phone);
  if (!key) return [];
  const digits = (col: string) => `right(regexp_replace(COALESCE(${col}, ''), '\\D', '', 'g'), 9)`;
  return query<PhoneMatch>(
    `SELECT 'lead' AS kind, id, name AS label, status AS detail FROM marketing_leads
      WHERE ${digits("phone")} = $1 AND ($2::text IS NULL OR id <> $2)
     UNION ALL
     SELECT 'booking', id, full_name, status::text FROM bookings WHERE ${digits("phone")} = $1
     UNION ALL
     SELECT 'patient', id, patient_number || ' · ' || full_name, '' FROM patients
      WHERE ${digits("phone")} = $1 OR ${digits("emergency_contact_phone")} = $1
     UNION ALL
     SELECT 'an_client', id, name, status FROM an_clients WHERE ${digits("phone")} = $1
     LIMIT 10`,
    [key, excludeLeadId]
  );
}

export interface CallItem {
  kind: "lead" | "booking";
  id: string;
  name: string;
  phone: string | null;
  business: string;
  interest: string | null;
  status: string;
  next_follow_up: string;
  overdue: boolean;
}

/** Leads (and, for Admins, bookings) to contact today or already overdue. */
export async function listCallToday(includeBookings: boolean, business: "AFYA_NYUMBANI" | "AN_GROUP" | null): Promise<CallItem[]> {
  const today = `(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date`;
  const leads = query<CallItem>(
    `SELECT 'lead' AS kind, id, name, phone, business, interest, status, next_follow_up::text AS next_follow_up,
            next_follow_up < ${today} AS overdue
       FROM marketing_leads
      WHERE status NOT IN ('CONVERTED', 'NOT_INTERESTED') AND converted_booking_id IS NULL
        AND next_follow_up <= ${today}
        AND ($1::text IS NULL OR business IN ($1, 'BOTH'))`,
    [business]
  );
  const bookings = includeBookings
    ? query<CallItem>(
        `SELECT 'booking' AS kind, id, full_name AS name, phone, 'AFYA_NYUMBANI' AS business,
                service_type AS interest, status::text AS status, next_follow_up_date::text AS next_follow_up,
                next_follow_up_date < ${today} AS overdue
           FROM bookings
          WHERE status IN ('NEW', 'ASSIGNED') AND patient_id IS NULL AND next_follow_up_date <= ${today}`
      )
    : Promise.resolve([] as CallItem[]);
  const all = [...(await leads), ...(await bookings)];
  return all.sort((a, b) => a.next_follow_up.localeCompare(b.next_follow_up) || a.name.localeCompare(b.name));
}

export interface SourceRow {
  kind: "lead" | "booking";
  source: string | null;
  total: number;
  converted: number;
}

/** Where people came from and how many became patients/clients; since = "YYYY-MM-DD" or all time. */
export async function getSourceReport(since: string | null): Promise<SourceRow[]> {
  const rows = await query<{ kind: "lead" | "booking"; source: string | null; total: string; converted: string }>(
    `SELECT 'lead' AS kind, source, COUNT(*)::text AS total,
            COUNT(*) FILTER (WHERE status = 'CONVERTED')::text AS converted
       FROM marketing_leads
      WHERE converted_booking_id IS NULL AND ($1::date IS NULL OR created_at >= $1::date)
      GROUP BY source
     UNION ALL
     SELECT 'booking', source, COUNT(*)::text, COUNT(*) FILTER (WHERE patient_id IS NOT NULL)::text
       FROM bookings
      WHERE ($1::date IS NULL OR created_at >= $1::date)
      GROUP BY source`,
    [since]
  );
  return rows
    .map((r) => ({ kind: r.kind, source: r.source, total: Number(r.total), converted: Number(r.converted) }))
    .sort((a, b) => b.total - a.total);
}

// ---------------- Visit summary (no patient details) ----------------

export interface VisitSummary {
  month: string;
  homeVisits: { total: number; completed: number; scheduled: number; cancelled: number };
  completedByType: { fullTime: number; partTime: number };
  partTimeVisits: number;
  daily: { day: string; completed: number }[];
  trend: { month: string; completed: number }[];
  patients: { total: number; newThisMonth: number; visitedThisMonth: number };
  staffOnVisits: number;
  topStaff: { staff_name: string; completed: number }[];
}

/**
 * Counts only: how much care Afya Nyumbani gave in a month, for marketing
 * posts and reports. No patient names, addresses or clinical notes.
 */
export async function getVisitSummary(month: string): Promise<VisitSummary> {
  const [status, types, ptv, daily, trend, patients, staff, top] = await Promise.all([
    query<{ status: string; n: string }>(
      `SELECT status, COUNT(*)::text AS n FROM home_visits
        WHERE to_char(visit_date, 'YYYY-MM') = $1 GROUP BY status`,
      [month]
    ),
    query<{ visit_type: string; n: string }>(
      `SELECT visit_type, COUNT(*)::text AS n FROM home_visits
        WHERE status = 'COMPLETED' AND to_char(visit_date, 'YYYY-MM') = $1 GROUP BY visit_type`,
      [month]
    ),
    queryOne<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM part_time_visits
        WHERE voided_at IS NULL AND to_char(visit_date, 'YYYY-MM') = $1`,
      [month]
    ),
    query<{ day: string; completed: string }>(
      `SELECT visit_date::text AS day, COUNT(*)::text AS completed FROM home_visits
        WHERE status = 'COMPLETED' AND to_char(visit_date, 'YYYY-MM') = $1
        GROUP BY visit_date ORDER BY visit_date`,
      [month]
    ),
    query<{ month: string; completed: string }>(
      `WITH months AS (
         SELECT to_char(d, 'YYYY-MM') AS m
           FROM generate_series(to_date($1, 'YYYY-MM') - interval '5 months', to_date($1, 'YYYY-MM'), interval '1 month') d
       )
       SELECT m AS month,
              (SELECT COUNT(*) FROM home_visits WHERE status = 'COMPLETED' AND to_char(visit_date, 'YYYY-MM') = m)::text AS completed
         FROM months ORDER BY m`,
      [month]
    ),
    queryOne<{ total: string; new_count: string; visited: string }>(
      `SELECT (SELECT COUNT(*) FROM patients)::text AS total,
              (SELECT COUNT(*) FROM patients
                WHERE to_char(created_at AT TIME ZONE 'Africa/Dar_es_Salaam', 'YYYY-MM') = $1)::text AS new_count,
              (SELECT COUNT(DISTINCT patient_id) FROM home_visits
                WHERE status = 'COMPLETED' AND to_char(visit_date, 'YYYY-MM') = $1)::text AS visited`,
      [month]
    ),
    queryOne<{ n: string }>(
      `SELECT COUNT(DISTINCT staff_id)::text AS n FROM home_visits
        WHERE status = 'COMPLETED' AND to_char(visit_date, 'YYYY-MM') = $1`,
      [month]
    ),
    query<{ staff_name: string; completed: string }>(
      `SELECT u.full_name AS staff_name, COUNT(hv.id)::text AS completed
         FROM home_visits hv
         JOIN staff s ON s.id = hv.staff_id
         JOIN users u ON u.id = s.user_id
        WHERE hv.status = 'COMPLETED' AND to_char(hv.visit_date, 'YYYY-MM') = $1
        GROUP BY u.full_name ORDER BY COUNT(hv.id) DESC, u.full_name LIMIT 5`,
      [month]
    ),
  ]);
  const byStatus = Object.fromEntries(status.map((r) => [r.status, Number(r.n)]));
  const byType = Object.fromEntries(types.map((r) => [r.visit_type, Number(r.n)]));
  return {
    month,
    homeVisits: {
      total: status.reduce((s, r) => s + Number(r.n), 0),
      completed: byStatus.COMPLETED ?? 0,
      scheduled: byStatus.SCHEDULED ?? 0,
      cancelled: byStatus.CANCELLED ?? 0,
    },
    completedByType: { fullTime: byType.FULL_TIME ?? 0, partTime: byType.PART_TIME ?? 0 },
    partTimeVisits: Number(ptv?.n ?? 0),
    daily: daily.map((d) => ({ day: d.day, completed: Number(d.completed) })),
    trend: trend.map((t) => ({ month: t.month, completed: Number(t.completed) })),
    patients: {
      total: Number(patients?.total ?? 0),
      newThisMonth: Number(patients?.new_count ?? 0),
      visitedThisMonth: Number(patients?.visited ?? 0),
    },
    staffOnVisits: Number(staff?.n ?? 0),
    topStaff: top.map((t) => ({ staff_name: t.staff_name, completed: Number(t.completed) })),
  };
}

// ---------------- Marketing dashboard ----------------

export interface MarketingDashboardData {
  followUps: Pick<LeadRow, "id" | "name" | "organization" | "phone" | "status" | "next_follow_up">[];
  openLeads: number;
  convertedThisMonth: number;
  tenderDeadlines: { id: string; title: string; procuring_entity: string; deadline_date: string }[];
  acceptedNotDelivered: number;
  acceptedNotPaid: number;
  myStrategies: Pick<StrategyRow, "id" | "title" | "status" | "admin_response" | "updated_at">[];
}

export async function getMarketingDashboard(userId: string, month: string): Promise<MarketingDashboardData> {
  const today = `(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date`;
  const [followUps, leadCounts, deadlines, tenders, strategies] = await Promise.all([
    query<MarketingDashboardData["followUps"][number]>(
      `SELECT id, name, organization, phone, status, next_follow_up::text AS next_follow_up
         FROM marketing_leads
        WHERE status NOT IN ('CONVERTED', 'NOT_INTERESTED') AND next_follow_up <= ${today} + 2
        ORDER BY next_follow_up LIMIT 8`
    ),
    queryOne<{ open: string; converted: string }>(
      `SELECT COUNT(*) FILTER (WHERE status NOT IN ('CONVERTED', 'NOT_INTERESTED'))::text AS open,
              COUNT(*) FILTER (WHERE status = 'CONVERTED'
                AND to_char(updated_at AT TIME ZONE 'Africa/Dar_es_Salaam', 'YYYY-MM') = $1)::text AS converted
         FROM marketing_leads`,
      [month]
    ),
    query<MarketingDashboardData["tenderDeadlines"][number]>(
      `SELECT id, title, procuring_entity, deadline_date::text AS deadline_date FROM an_tenders
        WHERE status IN ('IDENTIFIED', 'PREPARING') AND deadline_date BETWEEN ${today} AND ${today} + 14
        ORDER BY deadline_date LIMIT 5`
    ),
    queryOne<{ nd: string; np: string }>(
      `SELECT COUNT(*) FILTER (WHERE delivery_status IS DISTINCT FROM 'DELIVERED')::text AS nd,
              COUNT(*) FILTER (WHERE payment_status IS DISTINCT FROM 'PAID')::text AS np
         FROM an_tenders WHERE status = 'WON'`
    ),
    query<MarketingDashboardData["myStrategies"][number]>(
      `SELECT id, title, status, admin_response, updated_at FROM marketing_strategies
        WHERE created_by_id = $1 ORDER BY updated_at DESC LIMIT 5`,
      [userId]
    ),
  ]);
  return {
    followUps,
    openLeads: Number(leadCounts?.open ?? 0),
    convertedThisMonth: Number(leadCounts?.converted ?? 0),
    tenderDeadlines: deadlines,
    acceptedNotDelivered: Number(tenders?.nd ?? 0),
    acceptedNotPaid: Number(tenders?.np ?? 0),
    myStrategies: strategies,
  };
}
