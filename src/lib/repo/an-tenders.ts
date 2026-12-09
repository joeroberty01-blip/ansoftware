import { query, queryOne } from "../db";

export const TENDER_STATUSES = [
  "IDENTIFIED",
  "PREPARING",
  "SUBMITTED",
  "WON",
  "LOST",
  "NOT_BIDDING",
  "CANCELLED",
] as const;
export type TenderStatus = (typeof TENDER_STATUSES)[number];

export interface TenderRow {
  id: string;
  tender_number: string | null;
  title: string;
  procuring_entity: string;
  category: string | null;
  source: string | null;
  published_date: string | null;
  deadline_date: string | null;
  deadline_time: string | null;
  tender_security: string | null;
  bid_amount: string | null;
  contract_value: string | null;
  status: TenderStatus;
  submitted_at: string | null;
  result_date: string | null;
  responsible_user_id: string | null;
  responsible_name: string | null;
  contact: string | null;
  notes: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenderInput {
  tenderNumber: string | null;
  title: string;
  procuringEntity: string;
  category: string | null;
  source: string | null;
  publishedDate: string | null;
  deadlineDate: string | null;
  deadlineTime: string | null;
  tenderSecurity: string | null;
  bidAmount: string | null;
  contractValue: string | null;
  status: TenderStatus;
  submittedAt: string | null;
  resultDate: string | null;
  responsibleUserId: string | null;
  contact: string | null;
  notes: string | null;
}

const SELECT = `
  SELECT t.*, to_char(t.deadline_time, 'HH24:MI') AS deadline_time,
         r.full_name AS responsible_name, c.full_name AS created_by_name
    FROM an_tenders t
    LEFT JOIN users r ON r.id = t.responsible_user_id
    LEFT JOIN users c ON c.id = t.created_by_id`;

/** Open tenders first, by nearest deadline; finished ones after, newest first. */
export async function listTenders(): Promise<TenderRow[]> {
  return query<TenderRow>(
    `${SELECT}
     ORDER BY (t.status IN ('IDENTIFIED', 'PREPARING', 'SUBMITTED')) DESC,
              CASE WHEN t.status IN ('IDENTIFIED', 'PREPARING', 'SUBMITTED') THEN t.deadline_date END ASC NULLS LAST,
              t.updated_at DESC`
  );
}

export async function getTender(id: string): Promise<TenderRow | null> {
  return queryOne<TenderRow>(`${SELECT} WHERE t.id = $1`, [id]);
}

const COLUMNS: [keyof TenderInput, string][] = [
  ["tenderNumber", "tender_number"],
  ["title", "title"],
  ["procuringEntity", "procuring_entity"],
  ["category", "category"],
  ["source", "source"],
  ["publishedDate", "published_date"],
  ["deadlineDate", "deadline_date"],
  ["deadlineTime", "deadline_time"],
  ["tenderSecurity", "tender_security"],
  ["bidAmount", "bid_amount"],
  ["contractValue", "contract_value"],
  ["status", "status"],
  ["submittedAt", "submitted_at"],
  ["resultDate", "result_date"],
  ["responsibleUserId", "responsible_user_id"],
  ["contact", "contact"],
  ["notes", "notes"],
];

export async function createTender(input: TenderInput, createdById: string): Promise<string> {
  const cols = COLUMNS.map(([, c]) => c);
  const values = COLUMNS.map(([k]) => input[k]);
  const row = await queryOne<{ id: string }>(
    `INSERT INTO an_tenders (${cols.join(", ")}, created_by_id)
     VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}, $${cols.length + 1})
     RETURNING id`,
    [...values, createdById]
  );
  if (!row) throw new Error("Could not save the tender");
  return row.id;
}

export async function updateTender(id: string, input: TenderInput): Promise<boolean> {
  const sets = COLUMNS.map(([, c], i) => `${c} = $${i + 2}`);
  const rows = await query<{ id: string }>(
    `UPDATE an_tenders SET ${sets.join(", ")}, updated_at = now() WHERE id = $1 RETURNING id`,
    [id, ...COLUMNS.map(([k]) => input[k])]
  );
  return rows.length === 1;
}

/** People who can be put in charge of a tender: every approved account. */
export async function listTenderPeople(): Promise<{ id: string; full_name: string }[]> {
  return query<{ id: string; full_name: string }>(
    `SELECT id, full_name FROM users WHERE status = 'APPROVED' ORDER BY full_name`
  );
}
