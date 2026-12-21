import { NextRequest, NextResponse } from "next/server";
import { runAdminDailyReminders } from "@/lib/admin-alerts";
import { cronAuthorized } from "@/lib/cron-auth";
import { pushConfigured } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vercel Cron, 09:00 EAT daily (see vercel.json): lead follow-ups and growth plan reminders. */
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not set." }, { status: 503 });
  }
  if (!cronAuthorized(req)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  if (!pushConfigured()) {
    return NextResponse.json({ error: "VAPID keys are not set." }, { status: 503 });
  }
  try {
    const result = await runAdminDailyReminders();
    console.log("[cron] admin-reminders", JSON.stringify(result));
    return NextResponse.json(result);
  } catch (err) {
    console.error("[cron] admin-reminders failed:", err);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
