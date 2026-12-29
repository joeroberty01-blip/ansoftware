import { query, queryOne } from "../db";
import type { ClaimStatus, CoverStatus, Relationship } from "../insurance";
import type { ClaimInput, CoverInput } from "../validation/insurance";

export interface CoverRow {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_number: string | null;
  insurer: string;
  plan_name: string | null;
  member_number: string;
  policy_holder: string | null;
  relationship: Relationship;
  valid_from: string | null;
  valid_to: string | null;
  status: CoverStatus;
  notes: string | null;
  claim_count: number;
  owed: string; // approved money the insurer has not paid yet
}

export interface ClaimRow {
  id: string;
  claim_number: string;
  cover_id: string;
  patient_id: string;
  patient_name: string;
  insurer: string;
  member_number: string;
  service_date: string;
  service_description: string;
  amount_claimed: string;
  amount_approved: string | null;
  amount_paid: string;
  status: ClaimStatus;
  submitted_on: string | null;
  decided_on: string | null;
  paid_on: string | null;
  rejection_reason: string | null;
  notes: string | null;
}

export interface PatientOption {
  id: string;
  full_name: string;
  patient_number: string | null;
}

export interface InsuranceSummary {
  insured_patients: number;
  ending_soon: number;
  awaiting_decision_count: number;
  awaiting_decision_amount: string;
  owed_amount: string;
  rejected_count: number;
  paid_this_year: string;
}

export async function listCovers(): Promise<CoverRow[]> {
  return query<CoverRow>(
    `SELECT c.id, c.patient_id, p.full_name AS patient_name, p.patient_number,
            c.insurer, c.plan_name, c.member_number, c.policy_holder, c.relationship,
            c.valid_from::text AS valid_from, c.valid_to::text AS valid_to, c.status, c.notes,
            COALESCE(k.n, 0)::int AS claim_count, COALESCE(k.owed, 0)::text AS owed
       FROM patient_insurance c
       JOIN patients p ON p.id = c.patient_id
       LEFT JOIN LATERAL (
         SELECT COUNT(*) AS n,
                SUM(CASE WHEN x.status IN ('APPROVED', 'PARTLY_PAID')
                         THEN COALESCE(x.amount_approved, x.amount_claimed) - x.amount_paid ELSE 0 END) AS owed
           FROM insurance_claims x WHERE x.cover_id = c.id
       ) k ON true
      ORDER BY (c.status = 'ACTIVE') DESC, p.full_name, c.insurer`
  );
}

export async function listClaims(): Promise<ClaimRow[]> {
  return query<ClaimRow>(
    `SELECT x.id, x.claim_number, x.cover_id, x.patient_id, p.full_name AS patient_name,
            c.insurer, c.member_number,
            x.service_date::text AS service_date, x.service_description,
            x.amount_claimed::text AS amount_claimed, x.amount_approved::text AS amount_approved,
            x.amount_paid::text AS amount_paid, x.status,
            x.submitted_on::text AS submitted_on, x.decided_on::text AS decided_on, x.paid_on::text AS paid_on,
            x.rejection_reason, x.notes
       FROM insurance_claims x
       JOIN patients p ON p.id = x.patient_id
       JOIN patient_insurance c ON c.id = x.cover_id
      ORDER BY x.service_date DESC, x.claim_number DESC`
  );
}

export async function listPatientOptions(): Promise<PatientOption[]> {
  return query<PatientOption>(`SELECT id, full_name, patient_number FROM patients ORDER BY full_name`);
}

export async function insuranceSummary(today: string): Promise<InsuranceSummary> {
  const row = await queryOne<InsuranceSummary>(
    `SELECT
       (SELECT COUNT(DISTINCT patient_id) FROM patient_insurance
         WHERE status = 'ACTIVE' AND (valid_to IS NULL OR valid_to >= $1::date))::int AS insured_patients,
       (SELECT COUNT(*) FROM patient_insurance
         WHERE status = 'ACTIVE' AND valid_to BETWEEN $1::date AND $1::date + 30)::int AS ending_soon,
       (SELECT COUNT(*) FROM insurance_claims WHERE status = 'SUBMITTED')::int AS awaiting_decision_count,
       (SELECT COALESCE(SUM(amount_claimed), 0) FROM insurance_claims WHERE status = 'SUBMITTED')::text AS awaiting_decision_amount,
       (SELECT COALESCE(SUM(COALESCE(amount_approved, amount_claimed) - amount_paid), 0) FROM insurance_claims
         WHERE status IN ('APPROVED', 'PARTLY_PAID'))::text AS owed_amount,
       (SELECT COUNT(*) FROM insurance_claims WHERE status = 'REJECTED')::int AS rejected_count,
       (SELECT COALESCE(SUM(amount_paid), 0) FROM insurance_claims
         WHERE paid_on >= date_trunc('year', $1::date))::text AS paid_this_year`,
    [today]
  );
  return row as InsuranceSummary;
}

const blank = (v: string) => (v === "" ? null : v);

export async function createCover(d: CoverInput, userId: string): Promise<string> {
  const row = await queryOne<{ id: string }>(
    `INSERT INTO patient_insurance
       (patient_id, insurer, plan_name, member_number, policy_holder, relationship,
        valid_from, valid_to, status, notes, created_by_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [d.patientId, d.insurer, blank(d.planName), d.memberNumber, blank(d.policyHolder), d.relationship,
     blank(d.validFrom), blank(d.validTo), d.status, blank(d.notes), userId]
  );
  return (row as { id: string }).id;
}

export async function updateCover(id: string, d: CoverInput): Promise<boolean> {
  const rows = await query(
    `UPDATE patient_insurance
        SET patient_id = $2, insurer = $3, plan_name = $4, member_number = $5, policy_holder = $6,
            relationship = $7, valid_from = $8, valid_to = $9, status = $10, notes = $11, updated_at = now()
      WHERE id = $1 RETURNING id`,
    [id, d.patientId, d.insurer, blank(d.planName), d.memberNumber, blank(d.policyHolder), d.relationship,
     blank(d.validFrom), blank(d.validTo), d.status, blank(d.notes)]
  );
  return rows.length > 0;
}

export interface SettledClaim {
  status: ClaimStatus;
  amountApproved: string | null;
  amountPaid: string;
  submittedOn: string | null;
  decidedOn: string | null;
  paidOn: string | null;
}

export async function createClaim(d: ClaimInput, s: SettledClaim, userId: string): Promise<{ id: string; claimNumber: string } | null> {
  const cover = await queryOne<{ patient_id: string }>(`SELECT patient_id FROM patient_insurance WHERE id = $1`, [d.coverId]);
  if (!cover) return null;
  const row = await queryOne<{ id: string; claim_number: string }>(
    `INSERT INTO insurance_claims
       (claim_number, cover_id, patient_id, service_date, service_description, amount_claimed, amount_approved,
        amount_paid, status, submitted_on, decided_on, paid_on, rejection_reason, notes, created_by_id)
     VALUES ('CLM-' || to_char(now() AT TIME ZONE 'Africa/Dar_es_Salaam', 'YYYY') || '-' ||
             lpad(nextval('insurance_claim_seq')::text, 4, '0'),
             $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING id, claim_number`,
    [d.coverId, cover.patient_id, d.serviceDate, d.serviceDescription, d.amountClaimed, s.amountApproved,
     s.amountPaid, s.status, s.submittedOn, s.decidedOn, s.paidOn,
     s.status === "REJECTED" ? blank(d.rejectionReason) : null, blank(d.notes), userId]
  );
  return row ? { id: row.id, claimNumber: row.claim_number } : null;
}

export async function updateClaim(id: string, d: ClaimInput, s: SettledClaim): Promise<boolean> {
  const cover = await queryOne<{ patient_id: string }>(`SELECT patient_id FROM patient_insurance WHERE id = $1`, [d.coverId]);
  if (!cover) return false;
  const rows = await query(
    `UPDATE insurance_claims
        SET cover_id = $2, patient_id = $3, service_date = $4, service_description = $5, amount_claimed = $6,
            amount_approved = $7, amount_paid = $8, status = $9, submitted_on = $10, decided_on = $11,
            paid_on = $12, rejection_reason = $13, notes = $14, updated_at = now()
      WHERE id = $1 RETURNING id`,
    [id, d.coverId, cover.patient_id, d.serviceDate, d.serviceDescription, d.amountClaimed, s.amountApproved,
     s.amountPaid, s.status, s.submittedOn, s.decidedOn, s.paidOn,
     s.status === "REJECTED" ? blank(d.rejectionReason) : null, blank(d.notes)]
  );
  return rows.length > 0;
}
