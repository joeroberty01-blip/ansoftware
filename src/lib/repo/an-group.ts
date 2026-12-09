import { query, queryOne } from "../db";

// ---------- Clients ----------

export const CLIENT_TYPES = ["HOME", "OFFICE", "COMPANY", "INSTITUTION", "OTHER"] as const;
export const CLIENT_BILLING = ["PER_VISIT", "WEEKLY", "MONTHLY", "ONE_OFF", "CONTRACT"] as const;
export const CLIENT_STATUSES = ["PROSPECT", "ACTIVE", "PAUSED", "ENDED"] as const;

export interface AnClientRow {
  id: string;
  name: string;
  client_type: (typeof CLIENT_TYPES)[number];
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  location: string | null;
  services: string | null;
  billing: (typeof CLIENT_BILLING)[number];
  rate: string | null;
  start_date: string | null;
  end_date: string | null;
  status: (typeof CLIENT_STATUSES)[number];
  tender_id: string | null;
  tender_title: string | null;
  notes: string | null;
  income_total: string;
  last_payment: string | null;
  created_at: string;
}

export interface AnClientInput {
  name: string;
  clientType: (typeof CLIENT_TYPES)[number];
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  location: string | null;
  services: string | null;
  billing: (typeof CLIENT_BILLING)[number];
  rate: string | null;
  startDate: string | null;
  endDate: string | null;
  status: (typeof CLIENT_STATUSES)[number];
  tenderId: string | null;
  notes: string | null;
}

const CLIENT_COLUMNS: [keyof AnClientInput, string][] = [
  ["name", "name"],
  ["clientType", "client_type"],
  ["contactPerson", "contact_person"],
  ["phone", "phone"],
  ["email", "email"],
  ["location", "location"],
  ["services", "services"],
  ["billing", "billing"],
  ["rate", "rate"],
  ["startDate", "start_date"],
  ["endDate", "end_date"],
  ["status", "status"],
  ["tenderId", "tender_id"],
  ["notes", "notes"],
];

export async function listAnClients(): Promise<AnClientRow[]> {
  return query<AnClientRow>(
    `SELECT c.*, t.title AS tender_title,
            COALESCE(i.total, 0)::text AS income_total, i.last_payment
       FROM an_clients c
       LEFT JOIN an_tenders t ON t.id = c.tender_id
       LEFT JOIN (
         SELECT client_id, SUM(amount) AS total, MAX(received_date)::text AS last_payment
           FROM an_income WHERE voided_at IS NULL GROUP BY client_id
       ) i ON i.client_id = c.id
      ORDER BY CASE c.status WHEN 'ACTIVE' THEN 0 WHEN 'PROSPECT' THEN 1 WHEN 'PAUSED' THEN 2 ELSE 3 END,
               c.name`
  );
}

export async function anClientExists(id: string): Promise<boolean> {
  return !!(await queryOne(`SELECT 1 FROM an_clients WHERE id = $1`, [id]));
}

export async function getAnClientStatus(id: string): Promise<string | null> {
  return (await queryOne<{ status: string }>(`SELECT status FROM an_clients WHERE id = $1`, [id]))?.status ?? null;
}

export async function createAnClient(input: AnClientInput, createdById: string): Promise<string> {
  const cols = CLIENT_COLUMNS.map(([, c]) => c);
  const row = await queryOne<{ id: string }>(
    `INSERT INTO an_clients (${cols.join(", ")}, created_by_id)
     VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}, $${cols.length + 1}) RETURNING id`,
    [...CLIENT_COLUMNS.map(([k]) => input[k]), createdById]
  );
  if (!row) throw new Error("Could not save the client");
  return row.id;
}

export async function updateAnClient(id: string, input: AnClientInput): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `UPDATE an_clients SET ${CLIENT_COLUMNS.map(([, c], i) => `${c} = $${i + 2}`).join(", ")}, updated_at = now()
      WHERE id = $1 RETURNING id`,
    [id, ...CLIENT_COLUMNS.map(([k]) => input[k])]
  );
  return rows.length === 1;
}

// ---------- Income and expenses ----------

export const EXPENSE_CATEGORIES = [
  "SUPPLIES",
  "EQUIPMENT",
  "TRANSPORT",
  "WAGES",
  "TENDER_COSTS",
  "RENT_UTILITIES",
  "OTHER",
] as const;
export const PAYMENT_METHODS = ["CASH", "MPESA", "AIRTEL_MONEY", "MIXX_BY_YAS", "BANK_TRANSFER"] as const;

export interface AnIncomeRow {
  id: string;
  client_id: string | null;
  client_name: string | null;
  description: string;
  amount: string;
  received_date: string;
  payment_method: string;
  reference: string | null;
  voided_at: string | null;
  void_reason: string | null;
  voided_by_name: string | null;
  created_by_name: string | null;
}

export interface AnExpenseRow {
  id: string;
  category: (typeof EXPENSE_CATEGORIES)[number];
  description: string;
  amount: string;
  expense_date: string;
  payment_method: string;
  reference: string | null;
  client_id: string | null;
  client_name: string | null;
  tender_id: string | null;
  tender_title: string | null;
  voided_at: string | null;
  void_reason: string | null;
  voided_by_name: string | null;
  created_by_name: string | null;
}

/** month is "YYYY-MM". */
export async function listAnIncome(month: string): Promise<AnIncomeRow[]> {
  return query<AnIncomeRow>(
    `SELECT i.*, c.name AS client_name, v.full_name AS voided_by_name, u.full_name AS created_by_name
       FROM an_income i
       LEFT JOIN an_clients c ON c.id = i.client_id
       LEFT JOIN users v ON v.id = i.voided_by_id
       LEFT JOIN users u ON u.id = i.created_by_id
      WHERE to_char(i.received_date, 'YYYY-MM') = $1
      ORDER BY i.received_date DESC, i.created_at DESC`,
    [month]
  );
}

/** ownerId set: only the expenses that person recorded. */
export async function listAnExpenses(month: string, ownerId: string | null = null): Promise<AnExpenseRow[]> {
  return query<AnExpenseRow>(
    `SELECT e.*, c.name AS client_name, t.title AS tender_title,
            v.full_name AS voided_by_name, u.full_name AS created_by_name
       FROM an_expenses e
       LEFT JOIN an_clients c ON c.id = e.client_id
       LEFT JOIN an_tenders t ON t.id = e.tender_id
       LEFT JOIN users v ON v.id = e.voided_by_id
       LEFT JOIN users u ON u.id = e.created_by_id
      WHERE to_char(e.expense_date, 'YYYY-MM') = $1
        AND ($2::text IS NULL OR e.created_by_id = $2)
      ORDER BY e.expense_date DESC, e.created_at DESC`,
    [month, ownerId]
  );
}

export async function createAnIncome(
  input: {
    clientId: string | null;
    description: string;
    amount: string;
    receivedDate: string;
    paymentMethod: string;
    reference: string | null;
  },
  createdById: string
): Promise<string> {
  const row = await queryOne<{ id: string }>(
    `INSERT INTO an_income (client_id, description, amount, received_date, payment_method, reference, created_by_id)
     VALUES ($1, $2, $3, $4, $5::payment_method, $6, $7) RETURNING id`,
    [
      input.clientId,
      input.description,
      input.amount,
      input.receivedDate,
      input.paymentMethod,
      input.reference,
      createdById,
    ]
  );
  if (!row) throw new Error("Could not save the income");
  return row.id;
}

export async function createAnExpense(
  input: {
    category: string;
    description: string;
    amount: string;
    expenseDate: string;
    paymentMethod: string;
    reference: string | null;
    clientId: string | null;
    tenderId: string | null;
  },
  createdById: string
): Promise<string> {
  const row = await queryOne<{ id: string }>(
    `INSERT INTO an_expenses (category, description, amount, expense_date, payment_method, reference, client_id, tender_id, created_by_id)
     VALUES ($1, $2, $3, $4, $5::payment_method, $6, $7, $8, $9) RETURNING id`,
    [
      input.category,
      input.description,
      input.amount,
      input.expenseDate,
      input.paymentMethod,
      input.reference,
      input.clientId,
      input.tenderId,
      createdById,
    ]
  );
  if (!row) throw new Error("Could not save the expense");
  return row.id;
}

/**
 * Voids an income or expense entry: it stays on file but no longer counts.
 * Returns the amount voided, or null if the entry doesn't exist or was
 * already voided.
 */
export async function voidAnEntry(
  table: "an_income" | "an_expenses",
  id: string,
  reason: string,
  userId: string
): Promise<string | null> {
  const row = await queryOne<{ amount: string }>(
    `UPDATE ${table} SET voided_at = now(), voided_by_id = $2, void_reason = $3
      WHERE id = $1 AND voided_at IS NULL RETURNING amount`,
    [id, userId, reason]
  );
  return row?.amount ?? null;
}

export async function anEntryOwner(table: "an_income" | "an_expenses", id: string): Promise<string | null> {
  const row = await queryOne<{ created_by_id: string }>(`SELECT created_by_id FROM ${table} WHERE id = $1`, [id]);
  return row?.created_by_id ?? null;
}

export async function anTenderExists(id: string): Promise<boolean> {
  return !!(await queryOne(`SELECT 1 FROM an_tenders WHERE id = $1`, [id]));
}

// ---------- Overview ----------

export interface AnOverview {
  month: string;
  monthIncome: string;
  monthExpenses: string;
  yearIncome: string;
  yearExpenses: string;
  expensesByCategory: { category: string; total: string }[];
  trend: { month: string; income: string; expenses: string }[];
  activeClients: number;
  monthlyContractValue: string;
  openTenders: number;
  closingSoon: { id: string; title: string; deadline_date: string; deadline_time: string | null }[];
  submittedTenders: number;
}

/** month is "YYYY-MM"; the six-month trend ends at that month. */
export async function getAnOverview(month: string): Promise<AnOverview> {
  const year = month.slice(0, 4);
  const [totals, byCat, trend, clients, tenders, soon] = await Promise.all([
    queryOne<{ mi: string; me: string; yi: string; ye: string }>(
      `SELECT
         (SELECT COALESCE(SUM(amount),0) FROM an_income WHERE voided_at IS NULL AND to_char(received_date,'YYYY-MM') = $1)::text AS mi,
         (SELECT COALESCE(SUM(amount),0) FROM an_expenses WHERE voided_at IS NULL AND to_char(expense_date,'YYYY-MM') = $1)::text AS me,
         (SELECT COALESCE(SUM(amount),0) FROM an_income WHERE voided_at IS NULL AND to_char(received_date,'YYYY') = $2)::text AS yi,
         (SELECT COALESCE(SUM(amount),0) FROM an_expenses WHERE voided_at IS NULL AND to_char(expense_date,'YYYY') = $2)::text AS ye`,
      [month, year]
    ),
    query<{ category: string; total: string }>(
      `SELECT category, SUM(amount)::text AS total FROM an_expenses
        WHERE voided_at IS NULL AND to_char(expense_date,'YYYY-MM') = $1
        GROUP BY category ORDER BY SUM(amount) DESC`,
      [month]
    ),
    query<{ month: string; income: string; expenses: string }>(
      `WITH months AS (
         SELECT to_char(d, 'YYYY-MM') AS m
           FROM generate_series(to_date($1, 'YYYY-MM') - interval '5 months', to_date($1, 'YYYY-MM'), interval '1 month') d
       )
       SELECT m AS month,
              (SELECT COALESCE(SUM(amount),0) FROM an_income WHERE voided_at IS NULL AND to_char(received_date,'YYYY-MM') = m)::text AS income,
              (SELECT COALESCE(SUM(amount),0) FROM an_expenses WHERE voided_at IS NULL AND to_char(expense_date,'YYYY-MM') = m)::text AS expenses
         FROM months ORDER BY m`,
      [month]
    ),
    queryOne<{ active: string; monthly: string }>(
      `SELECT COUNT(*) FILTER (WHERE status = 'ACTIVE')::text AS active,
              COALESCE(SUM(rate) FILTER (WHERE status = 'ACTIVE' AND billing = 'MONTHLY'), 0)::text AS monthly
         FROM an_clients`
    ),
    queryOne<{ open: string; submitted: string }>(
      `SELECT COUNT(*) FILTER (WHERE status IN ('IDENTIFIED','PREPARING'))::text AS open,
              COUNT(*) FILTER (WHERE status = 'SUBMITTED')::text AS submitted
         FROM an_tenders`
    ),
    query<{ id: string; title: string; deadline_date: string; deadline_time: string | null }>(
      `SELECT id, title, deadline_date, to_char(deadline_time, 'HH24:MI') AS deadline_time FROM an_tenders
        WHERE status IN ('IDENTIFIED','PREPARING')
          AND deadline_date BETWEEN (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date
                                AND (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date + 14
        ORDER BY deadline_date, deadline_time NULLS LAST LIMIT 5`
    ),
  ]);
  return {
    month,
    monthIncome: totals?.mi ?? "0",
    monthExpenses: totals?.me ?? "0",
    yearIncome: totals?.yi ?? "0",
    yearExpenses: totals?.ye ?? "0",
    expensesByCategory: byCat,
    trend,
    activeClients: Number(clients?.active ?? 0),
    monthlyContractValue: clients?.monthly ?? "0",
    openTenders: Number(tenders?.open ?? 0),
    closingSoon: soon,
    submittedTenders: Number(tenders?.submitted ?? 0),
  };
}
