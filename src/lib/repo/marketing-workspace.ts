import { query, queryOne } from "../db";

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

/** Open leads first, by nearest follow-up; closed ones after, newest first. */
export async function listLeads(): Promise<LeadRow[]> {
  return query<LeadRow>(
    `SELECT l.*, u.full_name AS created_by_name
       FROM marketing_leads l
       JOIN users u ON u.id = l.created_by_id
      ORDER BY (l.status IN ('CONVERTED', 'NOT_INTERESTED')),
               l.next_follow_up ASC NULLS LAST,
               l.updated_at DESC`
  );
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
