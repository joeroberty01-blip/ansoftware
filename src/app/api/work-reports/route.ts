import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { workReportSchema } from "@/lib/validation/work-reports";
import {
  listMissingWorkReports,
  listMyWorkReports,
  listWorkReportsForPeriod,
  upsertWorkReport,
} from "@/lib/repo/work-reports";
import { PERIOD_TYPES, eatToday, periodFromStart, type PeriodType } from "@/lib/work-report-periods";

function periodType(v: string | null): PeriodType | undefined {
  return PERIOD_TYPES.includes(v as PeriodType) ? (v as PeriodType) : undefined;
}

/**
 * ?scope=team&type=WEEK&start=2026-12-07 → Admin: everyone's reports for that
 * period plus who hasn't sent one. Otherwise: your own reports.
 */
export async function GET(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });

  const sp = req.nextUrl.searchParams;
  const type = periodType(sp.get("type"));

  if (sp.get("scope") === "team") {
    if (session.role !== "ADMIN") {
      return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
    }
    const period = type ? periodFromStart(type, sp.get("start") ?? "") : null;
    if (!type || !period) {
      return NextResponse.json({ error: "Choose a valid period." }, { status: 400 });
    }
    const [reports, missing] = await Promise.all([
      listWorkReportsForPeriod(type, period.start),
      listMissingWorkReports(type, period.start),
    ]);
    return NextResponse.json({ period, reports, missing });
  }

  return NextResponse.json({ reports: await listMyWorkReports(session.id, type) });
}

/** Send (or update) your own report for a period that has started. */
export async function POST(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  }
  const parsed = workReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, { status: 400 });
  }
  const d = parsed.data;
  const period = periodFromStart(d.periodType, d.periodStart);
  if (!period) return NextResponse.json({ error: "Choose a valid period." }, { status: 400 });
  if (period.start > eatToday()) {
    return NextResponse.json({ error: "That period hasn't started yet." }, { status: 400 });
  }

  const saved = await upsertWorkReport({
    userId: session.id,
    periodType: d.periodType,
    periodStart: period.start,
    periodEnd: period.end,
    achievements: d.achievements,
    challenges: d.challenges,
    nextPlans: d.nextPlans,
    supportNeeded: d.supportNeeded,
  });
  return NextResponse.json(saved, { status: saved.created ? 201 : 200 });
}
