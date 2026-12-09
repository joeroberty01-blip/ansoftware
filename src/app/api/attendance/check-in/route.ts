import { NextResponse, after } from "next/server";
import { placeName } from "@/lib/place-name";
import { NO_GPS_REASONS } from "@/lib/geo";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { assertPatientAccess } from "@/lib/patient-access";
import { getStaffByUserId } from "@/lib/repo/staff";
import { AttendanceError, checkIn, setAttendancePlace } from "@/lib/repo/attendance";

export const runtime = "nodejs";

const MAX_PHOTO_BYTES = 800 * 1024;

function num(v: FormDataEntryValue | null): number | null {
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** "Check in": opens a shift with GPS and a selfie. Multipart form. */
export async function POST(req: Request) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  const staff = await getStaffByUserId(session.id);
  if (!staff) {
    return NextResponse.json({ error: "You don't have a staff profile." }, { status: 403 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid data." }, { status: 400 });
  }

  const patientId = form.get("patientId");
  const lat = num(form.get("lat"));
  const lng = num(form.get("lng"));
  const accuracy = num(form.get("accuracy"));
  const photo = form.get("photo");
  // The phone could give no location: the selfie and time are saved, with the reason.
  const noGpsRaw = form.get("noGps");
  const noGps = typeof noGpsRaw === "string" && NO_GPS_REASONS.includes(noGpsRaw) ? noGpsRaw : null;

  // "OFFICE": arrived at the office, not at a patient (e.g. the Marketing Officer).
  const atOffice = patientId === "OFFICE";
  if (typeof patientId !== "string" || !patientId) {
    return NextResponse.json({ error: "Select the patient you've arrived at, or the office." }, { status: 400 });
  }
  const hasGps = lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  if (!hasGps && !noGps) {
    return NextResponse.json(
      { error: "Location (GPS) not found. Turn on location on your phone, then tap \"Get location\"." },
      { status: 400 }
    );
  }
  if (!(photo instanceof File) || photo.size === 0) {
    return NextResponse.json({ error: "Take a selfie first." }, { status: 400 });
  }
  if (!photo.type.startsWith("image/")) {
    return NextResponse.json({ error: "The selfie must be a photo." }, { status: 400 });
  }
  if (photo.size > MAX_PHOTO_BYTES) {
    return NextResponse.json({ error: "The photo is too large. Please try again." }, { status: 413 });
  }

  if (!atOffice) {
    const denied = await assertPatientAccess(session, patientId);
    if (denied) return denied;
  }

  try {
    const row = await checkIn({
      staffId: staff.id,
      patientId: atOffice ? null : patientId,
      lat: hasGps ? lat : null,
      lng: hasGps ? lng : null,
      accuracyM: hasGps ? accuracy : null,
      noGps: hasGps ? null : noGps,
      photo: { mime: photo.type, data: Buffer.from(await photo.arrayBuffer()) },
      userAgent: req.headers.get("user-agent"),
    });
    await logAudit({
      userId: session.id,
      action: "ATTENDANCE_CHECK_IN",
      entity: "staff_attendance",
      entityId: row.id,
      meta: { patientId: atOffice ? null : patientId, office: atOffice, distanceM: row.check_in_distance_m, lateMinutes: row.late_minutes, noGps: row.check_in_no_gps },
    }).catch(() => undefined);
    // The place name is looked up after replying, so check-in stays fast.
    after(async () => {
      if (lat == null || lng == null || !hasGps) return;
      const place = await placeName(lat, lng);
      if (place) await setAttendancePlace(row.id, "in", place).catch(() => undefined);
    });
    return NextResponse.json({ attendance: row }, { status: 201 });
  } catch (err) {
    if (err instanceof AttendanceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[attendance] check-in failed:", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
