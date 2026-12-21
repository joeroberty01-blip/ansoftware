import { NextRequest, NextResponse } from "next/server";
import { runAutoInvoicing } from "@/lib/auto-invoicing";
import { cronAuthorized } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Vercel Cron, 06:00 EAT daily (see vercel.json): automatic client invoices. */
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not set." }, { status: 503 });
  }
  if (!cronAuthorized(req)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  try {
    const result = await runAutoInvoicing();
    console.log("[cron] auto-invoices", JSON.stringify(result));
    return NextResponse.json(result);
  } catch (err) {
    console.error("[cron] auto-invoices failed:", err);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
