import { NextResponse } from "next/server";
import { darMonth, requireMarketing } from "@/lib/marketing-access";
import { getSourceReport } from "@/lib/repo/marketing-workspace";

/** ?period=month|year|all: where leads and bookings came from, and how many became clients. */
export async function GET(req: Request) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const period = new URL(req.url).searchParams.get("period");
  const month = darMonth();
  const since = period === "all" ? null : period === "year" ? `${month.slice(0, 4)}-01-01` : `${month}-01`;
  return NextResponse.json({ since, rows: await getSourceReport(since) });
}
