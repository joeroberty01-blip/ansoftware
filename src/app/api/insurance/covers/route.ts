import { NextResponse } from "next/server";
import { billingUser } from "@/lib/billing-access";
import { logAudit } from "@/lib/audit";
import { createCover } from "@/lib/repo/insurance";
import { coverSchema } from "@/lib/validation/insurance";

/** Records the health cover a patient holds. */
export async function POST(req: Request) {
  const { user, error } = await billingUser();
  if (!user) return error;
  const parsed = coverSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, { status: 400 });
  }
  try {
    const id = await createCover(parsed.data, user.id);
    await logAudit({
      userId: user.id,
      action: "INSURANCE_COVER_ADDED",
      entity: "PATIENT_INSURANCE",
      entityId: id,
      meta: { patientId: parsed.data.patientId, insurer: parsed.data.insurer },
    });
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    if ((err as { code?: string }).code === "23503") {
      return NextResponse.json({ error: "Patient not found." }, { status: 400 });
    }
    throw err;
  }
}
