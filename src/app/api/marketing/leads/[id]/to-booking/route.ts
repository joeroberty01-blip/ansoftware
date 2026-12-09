import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { forbidden, requireMarketing } from "@/lib/marketing-access";
import { createBookingFromLead } from "@/lib/repo/marketing-workspace";

/** Admins: a home-care lead asked for the service, so it becomes a booking. */
export async function POST(_req: Request, ctx: RouteContext<"/api/marketing/leads/[id]/to-booking">) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  if (session.role !== "ADMIN") return forbidden();
  const { id } = await ctx.params;
  const result = await createBookingFromLead(id, session.id);
  if (!result) {
    return NextResponse.json({ error: "Add the lead's phone number first: a booking needs one." }, { status: 400 });
  }
  if (result.created) {
    await logAudit({ userId: session.id, action: "BOOKING_CREATED", entity: "booking", entityId: result.id, meta: { fromLead: id } });
    await logAudit({ userId: session.id, action: "MARKETING_LEAD_TO_BOOKING", entity: "marketing_lead", entityId: id, meta: { bookingId: result.id } });
  }
  return NextResponse.json({ bookingId: result.id, created: result.created });
}
