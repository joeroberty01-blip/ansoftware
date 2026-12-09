import { NextResponse } from "next/server";
import { requireMarketing } from "@/lib/marketing-access";
import { listCallToday } from "@/lib/repo/marketing-workspace";

/** Who to call today or overdue: leads, plus bookings for Admins. ?business= narrows the leads. */
export async function GET(req: Request) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const b = new URL(req.url).searchParams.get("business");
  const business = b === "AFYA_NYUMBANI" || b === "AN_GROUP" ? b : null;
  const isAdmin = session.role === "ADMIN";
  return NextResponse.json({ items: await listCallToday(isAdmin && business !== "AN_GROUP", business), isAdmin });
}
