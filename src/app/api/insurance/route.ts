import { NextResponse } from "next/server";
import { billingUser } from "@/lib/billing-access";
import { eatToday } from "@/lib/work-report-periods";
import { insuranceSummary, listClaims, listCovers, listPatientOptions } from "@/lib/repo/insurance";

/** Everything the Afya Insurance page shows: covers, claims, totals and the patient list. */
export async function GET() {
  const { user, error } = await billingUser();
  if (!user) return error;
  const [summary, covers, claims, patients] = await Promise.all([
    insuranceSummary(eatToday()),
    listCovers(),
    listClaims(),
    listPatientOptions(),
  ]);
  return NextResponse.json({ summary, covers, claims, patients });
}
