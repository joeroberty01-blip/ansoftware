import { NextResponse } from "next/server";
import { billingUser } from "@/lib/billing-access";
import { logAudit } from "@/lib/audit";
import { updateCover } from "@/lib/repo/insurance";
import { coverSchema } from "@/lib/validation/insurance";

/** Edits a cover, or marks it Suspended / Ended. Covers are never deleted. */
export async function PUT(req: Request, ctx: RouteContext<"/api/insurance/covers/[id]">) {
  const { user, error } = await billingUser();
  if (!user) return error;
  const parsed = coverSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, { status: 400 });
  }
  const { id } = await ctx.params;
  try {
    if (!(await updateCover(id, parsed.data))) {
      return NextResponse.json({ error: "Insurance record not found." }, { status: 404 });
    }
  } catch (err) {
    if ((err as { code?: string }).code === "23503") {
      return NextResponse.json({ error: "Patient not found." }, { status: 400 });
    }
    throw err;
  }
  await logAudit({
    userId: user.id,
    action: "INSURANCE_COVER_UPDATED",
    entity: "PATIENT_INSURANCE",
    entityId: id,
    meta: { status: parsed.data.status, insurer: parsed.data.insurer },
  });
  return NextResponse.json({ ok: true });
}
