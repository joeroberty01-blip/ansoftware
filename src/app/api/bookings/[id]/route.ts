import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { updateBookingSchema } from "@/lib/validation/bookings";
import { deleteBooking, getBookingById, updateBooking } from "@/lib/repo/bookings";
import { logAudit } from "@/lib/audit";
import { convertLeadsOfBooking } from "@/lib/repo/marketing-workspace";
import { queryOne } from "@/lib/db";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/bookings/[id]">
) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
  }

  const { id } = await ctx.params;
  const booking = await getBookingById(id);
  if (!booking) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  return NextResponse.json({ booking });
}

export async function PATCH(
  req: Request,
  ctx: RouteContext<"/api/bookings/[id]">
) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
  }

  const { id } = await ctx.params;
  const existing = await getBookingById(id);
  if (!existing) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid data" },
      { status: 400 }
    );
  }
  const d = parsed.data;

  const booking = await updateBooking(id, {
    status: d.status,
    assignedStaffId:
      d.assignedStaffId === undefined ? undefined : d.assignedStaffId || null,
    patientId: d.patientId === undefined ? undefined : d.patientId || null,
    notes: d.notes === undefined ? undefined : d.notes || null,
    source: d.source,
    sourceDetail: d.sourceDetail === undefined ? undefined : d.sourceDetail || null,
    nextFollowUpDate:
      d.nextFollowUpDate === undefined ? undefined : d.nextFollowUpDate || null,
  });

  // Linked to a patient: the lead this request came from became that patient too.
  if (d.patientId) {
    const leads = await convertLeadsOfBooking(id, d.patientId).catch(() => [] as string[]);
    for (const leadId of leads) {
      await logAudit({
        userId: session.id,
        action: "MARKETING_LEAD_CONVERTED",
        entity: "marketing_lead",
        entityId: leadId,
        meta: { patientId: d.patientId, bookingId: id },
      }).catch(() => undefined);
    }
  }

  return NextResponse.json({ booking });
}

export async function DELETE(
  _req: Request,
  ctx: RouteContext<"/api/bookings/[id]">
) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
  }

  const { id } = await ctx.params;
  // A request that came from a follow-up lead keeps that history: it is cancelled, not deleted.
  const fromLead = await queryOne<{ id: string }>(`SELECT id FROM marketing_leads WHERE converted_booking_id = $1 LIMIT 1`, [id]);
  if (fromLead) {
    return NextResponse.json(
      { error: "This request came from a follow-up lead, so it can't be deleted. Set its status to Cancelled instead." },
      { status: 409 }
    );
  }
  const deleted = await deleteBooking(id);
  if (!deleted) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
