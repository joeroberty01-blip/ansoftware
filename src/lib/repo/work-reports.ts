import { query, queryOne } from "../db";
import type { PeriodType } from "../work-report-periods";

export interface WorkReportRow {
  id: string;
  user_id: string;
  period_type: PeriodType;
  period_start: string;
  period_end: string;
  achievements: string;
  challenges: string | null;
  next_plans: string | null;
  support_needed: string | null;
  admin_comment: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  full_name: string;
  role: string;
  profession: string | null;
}

const SELECT = `
  SELECT r.id, r.user_id, r.period_type,
         r.period_start::text AS period_start, r.period_end::text AS period_end,
         r.achievements, r.challenges, r.next_plans, r.support_needed,
         r.admin_comment, rv.full_name AS reviewed_by_name, r.reviewed_at::text AS reviewed_at,
         r.created_at::text AS created_at, r.updated_at::text AS updated_at,
         u.full_name, u.role::text AS role, s.profession::text AS profession
    FROM work_reports r
    JOIN users u ON u.id = r.user_id
    LEFT JOIN staff s ON s.user_id = r.user_id
    LEFT JOIN users rv ON rv.id = r.reviewed_by_id`;

/** One person's reports, newest period first. */
export async function listMyWorkReports(userId: string, type?: PeriodType): Promise<WorkReportRow[]> {
  return query<WorkReportRow>(
    `${SELECT}
     WHERE r.user_id = $1 AND ($2::text IS NULL OR r.period_type = $2)
     ORDER BY r.period_start DESC, r.period_type
     LIMIT 100`,
    [userId, type ?? null]
  );
}

/** Everyone's reports for one period (Admin). */
export async function listWorkReportsForPeriod(type: PeriodType, start: string): Promise<WorkReportRow[]> {
  return query<WorkReportRow>(
    `${SELECT}
     WHERE r.period_type = $1 AND r.period_start = $2
     ORDER BY u.full_name`,
    [type, start]
  );
}

/** Approved, active people who have not sent a report for this period (Admin). */
export async function listMissingWorkReports(
  type: PeriodType,
  start: string
): Promise<{ user_id: string; full_name: string; role: string; profession: string | null }[]> {
  return query(
    `SELECT u.id AS user_id, u.full_name, u.role::text AS role, s.profession::text AS profession
       FROM users u
       LEFT JOIN staff s ON s.user_id = u.id
      WHERE u.status = 'APPROVED'
        AND (s.id IS NULL OR s.employment_status::text <> 'TERMINATED')
        AND NOT EXISTS (
          SELECT 1 FROM work_reports r
           WHERE r.user_id = u.id AND r.period_type = $1 AND r.period_start = $2)
      ORDER BY u.full_name`,
    [type, start]
  );
}

/** Saves this person's report for the period; sending again updates it. */
export async function upsertWorkReport(input: {
  userId: string;
  periodType: PeriodType;
  periodStart: string;
  periodEnd: string;
  achievements: string;
  challenges: string | null;
  nextPlans: string | null;
  supportNeeded: string | null;
}): Promise<{ id: string; created: boolean }> {
  const row = await queryOne<{ id: string; created: boolean }>(
    `INSERT INTO work_reports (user_id, period_type, period_start, period_end,
                               achievements, challenges, next_plans, support_needed)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (user_id, period_type, period_start) DO UPDATE
       SET achievements = EXCLUDED.achievements,
           challenges = EXCLUDED.challenges,
           next_plans = EXCLUDED.next_plans,
           support_needed = EXCLUDED.support_needed,
           updated_at = now()
     RETURNING id, (xmax = 0) AS created`,
    [
      input.userId,
      input.periodType,
      input.periodStart,
      input.periodEnd,
      input.achievements,
      input.challenges,
      input.nextPlans,
      input.supportNeeded,
    ]
  );
  if (!row) throw new Error("Could not save the work report");
  return row;
}

/** Admin's comment on a report. An empty comment removes it. */
export async function commentOnWorkReport(id: string, comment: string, adminId: string): Promise<boolean> {
  const rows = await query(
    `UPDATE work_reports
        SET admin_comment = NULLIF($2, ''),
            reviewed_by_id = CASE WHEN $2 = '' THEN NULL ELSE $3 END,
            reviewed_at = CASE WHEN $2 = '' THEN NULL ELSE now() END
      WHERE id = $1
      RETURNING id`,
    [id, comment, adminId]
  );
  return rows.length > 0;
}
