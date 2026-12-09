import { query, queryOne, withTransaction } from "../db";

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
export const DELIVERY_STATUSES = ["NOT_DELIVERED", "PARTLY_DELIVERED", "DELIVERED"] as const;
export const TENDER_PAYMENT_STATUSES = ["UNPAID", "PARTLY_PAID", "PAID"] as const;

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
  delivery_status: (typeof DELIVERY_STATUSES)[number] | null;
  payment_status: (typeof TENDER_PAYMENT_STATUSES)[number] | null;
  item_count: number;
  items_total: string | null;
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
  deliveryStatus: (typeof DELIVERY_STATUSES)[number] | null;
  paymentStatus: (typeof TENDER_PAYMENT_STATUSES)[number] | null;
  submittedAt: string | null;
  resultDate: string | null;
  responsibleUserId: string | null;
  contact: string | null;
  notes: string | null;
}

const SELECT = `
  SELECT t.*, to_char(t.deadline_time, 'HH24:MI') AS deadline_time,
         r.full_name AS responsible_name, c.full_name AS created_by_name,
         COALESCE(i.item_count, 0)::int AS item_count, i.items_total
    FROM an_tenders t
    LEFT JOIN (
      SELECT tender_id, count(*) AS item_count, sum(quantity * unit_price) AS items_total
        FROM an_tender_items WHERE removed_at IS NULL GROUP BY tender_id
    ) i ON i.tender_id = t.id
    LEFT JOIN users r ON r.id = t.responsible_user_id
    LEFT JOIN users c ON c.id = t.created_by_id`;

/** Open tenders first, by nearest deadline; finished ones after, newest first. */
export async function listTenders(): Promise<TenderRow[]> {
  return query<TenderRow>(
    `${SELECT}
     ORDER BY (t.status IN ('IDENTIFIED', 'PREPARING', 'SUBMITTED')) DESC,
              CASE WHEN t.status IN ('IDENTIFIED', 'PREPARING', 'SUBMITTED') THEN t.deadline_date END ASC NULLS LAST,
              t.updated_at DESC, t.tender_number`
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
  ["deliveryStatus", "delivery_status"],
  ["paymentStatus", "payment_status"],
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

export interface TenderItemRow {
  id: string;
  line_no: number;
  item: string;
  unit: string | null;
  quantity: string;
  unit_price: string;
  total: string;
  remark: string | null;
}

export interface TenderItemInput {
  item: string;
  unit: string | null;
  quantity: string;
  unitPrice: string;
  remark: string | null;
}

export async function listTenderItems(tenderId: string): Promise<TenderItemRow[]> {
  return query<TenderItemRow>(
    `SELECT id, line_no, item, unit, quantity, unit_price, (quantity * unit_price) AS total, remark
       FROM an_tender_items
      WHERE tender_id = $1 AND removed_at IS NULL
      ORDER BY line_no`,
    [tenderId]
  );
}

/**
 * Replaces a tender's item lines. Old lines are kept with removed_at set
 * (records are never deleted), then the new list is inserted in order.
 */
export async function replaceTenderItems(
  tenderId: string,
  items: TenderItemInput[],
  userId: string
): Promise<void> {
  await withTransaction(async (c) => {
    await c.query(
      `UPDATE an_tender_items SET removed_at = now() WHERE tender_id = $1 AND removed_at IS NULL`,
      [tenderId]
    );
    for (const [i, it] of items.entries()) {
      await c.query(
        `INSERT INTO an_tender_items (tender_id, line_no, item, unit, quantity, unit_price, remark, created_by_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [tenderId, i + 1, it.item, it.unit, it.quantity, it.unitPrice, it.remark, userId]
      );
    }
  });
}

/** People who can be put in charge of a tender: every approved account. */
export async function listTenderPeople(): Promise<{ id: string; full_name: string }[]> {
  return query<{ id: string; full_name: string }>(
    `SELECT id, full_name FROM users WHERE status = 'APPROVED' ORDER BY full_name`
  );
}
