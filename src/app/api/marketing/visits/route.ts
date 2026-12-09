import { NextResponse } from "next/server";
import { monthFrom, requireMarketing } from "@/lib/marketing-access";
import { getVisitSummary } from "@/lib/repo/marketing-workspace";

// Counts only, no patient details: see getVisitSummary.
export async function GET(req: Request) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  return NextResponse.json(await getVisitSummary(monthFrom(req)));
}
