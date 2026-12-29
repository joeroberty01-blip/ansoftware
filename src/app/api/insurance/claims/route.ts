import { NextResponse } from "next/server";
import { billingUser } from "@/lib/billing-access";
import { logAudit } from "@/lib/audit";
import { settleClaim } from "@/lib/insurance";
import { createClaim } from "@/lib/repo/insurance";
import { eatToday } from "@/lib/work-report-periods";
import { claimSchema } from "@/lib/validation/insurance";

/** Starts a claim for a patient's care. */
export async function POST(req: Request) {
  const { user, error } = await billingUser();
  if (!user) return error;
  const parsed = claimSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, { status: 400 });
  }
  const settled = settleClaim(parsed.data, eatToday());
  if (!settled.ok) return NextResponse.json({ error: settled.error }, { status: 400 });
  const made = await createClaim(parsed.data, settled, user.id);
  if (!made) return NextResponse.json({ error: "Insurance record not found." }, { status: 400 });
  await logAudit({
    userId: user.id,
    action: "INSURANCE_CLAIM_ADDED",
    entity: "INSURANCE_CLAIM",
    entityId: made.id,
    amount: parsed.data.amountClaimed,
    meta: { claimNumber: made.claimNumber, status: settled.status },
  });
  return NextResponse.json({ id: made.id, claimNumber: made.claimNumber }, { status: 201 });
}
