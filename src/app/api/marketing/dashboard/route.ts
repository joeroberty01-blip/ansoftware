import { NextResponse } from "next/server";
import { darMonth, requireMarketing } from "@/lib/marketing-access";
import { getMarketingDashboard, getVisitSummary } from "@/lib/repo/marketing-workspace";
import { countPostsThisMonth } from "@/lib/repo/marketing";
import { getStaffByUserId } from "@/lib/repo/staff";
import { listDutiesDueTodayForStaff } from "@/lib/repo/duties";
import { getExpenseSummaryForUser, listExpensesForUser } from "@/lib/repo/expenses";

/** The Marketing Officer's home page. Money shown is only their own expenses. */
export async function GET() {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const month = darMonth();
  const [y, m] = month.split("-").map(Number);
  const from = `${month}-01`;
  const to = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const staff = await getStaffByUserId(session.id);
  const [dash, visits, posts, duties, myExpenses, mySpend] = await Promise.all([
    getMarketingDashboard(session.id, month),
    getVisitSummary(month),
    countPostsThisMonth(),
    staff ? listDutiesDueTodayForStaff(staff.id) : Promise.resolve([]),
    listExpensesForUser(session.id, 5),
    getExpenseSummaryForUser(session.id, from, to),
  ]);
  return NextResponse.json({
    fullName: session.fullName,
    month,
    ...dash,
    visitsCompleted: visits.homeVisits.completed,
    patientsVisited: visits.patients.visitedThisMonth,
    postsThisMonth: posts,
    duties,
    myExpenses,
    mySpendThisMonth: mySpend.totalThisMonth,
  });
}
