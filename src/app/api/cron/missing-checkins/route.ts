import { NextRequest, NextResponse } from "next/server";
import { runMissingCheckInAlert } from "@/lib/checkin-alerts";
import { cronAuthorized } from "@/lib/cron-auth";
import { pushConfigured } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vercel Cron, 07:30 Dar es Salaam (see vercel.json). */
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
    const result = await runMissingCheckInAlert();
    console.log("[cron] missing-checkins", JSON.stringify(result));
    return NextResponse.json(result);
  } catch (err) {
    console.error("[cron] missing-checkins failed:", err);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
