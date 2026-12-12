import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { GROWTH_PLAN_HTML } from "@/lib/growth-plan-html";

/** The 2027 growth plan page, Admin only. Shown inside /growth-plan. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Admin only" }, { status: 403 });

  return new NextResponse(GROWTH_PLAN_HTML, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Frame-Options": "SAMEORIGIN",
    },
  });
}
