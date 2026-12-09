import { NextResponse } from "next/server";
import { requireMarketing } from "@/lib/marketing-access";
import { findPhoneMatches } from "@/lib/repo/marketing-workspace";

/** ?phone=...&exclude=<leadId>: who is already on file with this number. */
export async function GET(req: Request) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const params = new URL(req.url).searchParams;
  const phone = params.get("phone") ?? "";
  const matches = await findPhoneMatches(phone, params.get("exclude"));
  // Bookings are Admin-only: others just learn the number is already a request.
  const shown = session.role === "ADMIN" ? matches : matches.map((m) => (m.kind === "booking" ? { ...m, id: "" } : m));
  return NextResponse.json({ matches: shown });
}
