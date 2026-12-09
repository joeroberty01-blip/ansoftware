import { canAddPatientsAndStaff } from "@/lib/permissions";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { createPatientSchema } from "@/lib/validation/patients";
import { createPatient, listPatients } from "@/lib/repo/patients";
import { getStaffByUserId } from "@/lib/repo/staff";
import { convertLeadToPatient, getLeadStatus } from "@/lib/repo/marketing-workspace";

export async function GET(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json(
      { error: "Please sign in first." },
      { status: 401 }
    );
  }

  const search = req.nextUrl.searchParams.get("search") ?? undefined;
  const assignedToMe = req.nextUrl.searchParams.get("assignedToMe") === "true";
  const staffIdParam = req.nextUrl.searchParams.get("staffId") ?? undefined;

  let assignedStaffId: string | undefined;
  if (session.role !== "ADMIN") {
    const ownStaff = await getStaffByUserId(session.id);
    if (!ownStaff) {
      return NextResponse.json({ patients: [] });
    }
    // ADMIN_STAFF is a front-desk/admin support role, not a clinical role
    // tied to specific patients — they see the full patient list like an
    // Admin. Every other profession is scoped to their own assignments,
    // not an optional filter, always enforced regardless of any query param.
    // The Chief C.O sees every patient too (same rule as patient-access.ts),
    // or only their own when asking for assignedToMe.
    const seesAll =
      ownStaff.profession === "ADMIN_STAFF" || (ownStaff.is_chief_co && !assignedToMe);
    if (!seesAll) {
      assignedStaffId = ownStaff.id;
    }
  } else if (assignedToMe) {
    const ownStaff = await getStaffByUserId(session.id);
    if (!ownStaff) {
      return NextResponse.json({ patients: [] });
    }
    assignedStaffId = ownStaff.id;
  } else if (staffIdParam) {
    // Admin looking up a specific staff member's assigned patients
    // (e.g. from that staff member's detail page).
    assignedStaffId = staffIdParam;
  }

  const patients = await listPatients({ search, assignedStaffId });
  return NextResponse.json({ patients });
}

export async function POST(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json(
      { error: "Please sign in first." },
      { status: 401 }
    );
  }
  if (!(await canAddPatientsAndStaff(session))) {
    return NextResponse.json(
      { error: "You don't have permission. Contact the Admin to register a new patient." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const parsed = createPatientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid data" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const patient = await createPatient({
    fullName: d.fullName,
    dateOfBirth: d.dateOfBirth ? d.dateOfBirth : null,
    gender: d.gender ? d.gender : null,
    phone: d.phone ? d.phone : null,
    email: d.email ? d.email : null,
    address: d.address ? d.address : null,
    emergencyContactName: d.emergencyContactName ? d.emergencyContactName : null,
    emergencyContactPhone: d.emergencyContactPhone ? d.emergencyContactPhone : null,
    bloodType: d.bloodType ? d.bloodType : null,
    allergies: d.allergies ? d.allergies : null,
    chronicConditions: d.chronicConditions ? d.chronicConditions : null,
    notes: d.notes ? d.notes : null,
    createdById: session.id,
  });

  await logAudit({ userId: session.id, action: "PATIENT_CREATED", entity: "patient", entityId: patient.id });

  // Registered from a follow-up lead: mark that lead as having become this patient.
  const leadId = typeof body?.leadId === "string" ? body.leadId : null;
  if (leadId) {
    const status = await getLeadStatus(leadId).catch(() => null);
    if (status && status !== "CONVERTED" && (await convertLeadToPatient(leadId, patient.id).catch(() => false))) {
      await logAudit({
        userId: session.id,
        action: "MARKETING_LEAD_CONVERTED",
        entity: "marketing_lead",
        entityId: leadId,
        meta: { patientId: patient.id },
      }).catch(() => undefined);
    }
  }
  return NextResponse.json({ patient }, { status: 201 });
}
