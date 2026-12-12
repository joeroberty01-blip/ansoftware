import { NextResponse, after } from "next/server";
import { alertNewBooking } from "@/lib/admin-alerts";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createBookingSchema } from "@/lib/validation/bookings";
import { createBooking, getBookingStats, listBookings } from "@/lib/repo/bookings";

export async function GET(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
  }

  const status = req.nextUrl.searchParams.get("status") ?? undefined;
  const due = req.nextUrl.searchParams.get("due") === "1";
  const [bookings, stats] = await Promise.all([
    listBookings({ status, due }),
    getBookingStats(),
  ]);
  return NextResponse.json({ bookings, stats });
}

export async function POST(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
  }

  const body = await req.json();
  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid data" },
      { status: 400 }
    );
  }
  const d = parsed.data;

  const booking = await createBooking({
    fullName: d.fullName,
    phone: d.phone,
    serviceType: d.serviceType,
    preferredDate: d.preferredDate ? d.preferredDate : null,
    notes: d.notes ? d.notes : null,
    createdById: session.id,
    source: d.source ?? null,
    sourceDetail: d.sourceDetail ? d.sourceDetail : null,
    nextFollowUpDate: d.nextFollowUpDate ? d.nextFollowUpDate : null,
  });

  after(() => alertNewBooking(booking, session.id));
  return NextResponse.json({ booking }, { status: 201 });
}
