import { NextResponse } from "next/server";
import { billingUser } from "@/lib/billing-access";
import { logAudit } from "@/lib/audit";
import { settleClaim } from "@/lib/insurance";
import { updateClaim } from "@/lib/repo/insurance";
import { eatToday } from "@/lib/work-report-periods";
import { claimSchema } from "@/lib/validation/insurance";

/** Updates a claim: sent, approved, paid, rejected or cancelled. Claims are never deleted. */
export async function PUT(req: Request, ctx: RouteContext<"/api/insurance/claims/[id]">) {
  const { user, error } = await billingUser();
  if (!user) return error;
  const parsed = claimSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, { status: 400 });
  }
  const settled = settleClaim(parsed.data, eatToday());
  if (!settled.ok) return NextResponse.json({ error: settled.error }, { status: 400 });
  const { id } = await ctx.params;
  if (!(await updateClaim(id, parsed.data, settled))) {
    return NextResponse.json({ error: "Claim not found." }, { status: 404 });
  }
  await logAudit({
    userId: user.id,
    action: "INSURANCE_CLAIM_UPDATED",
    entity: "INSURANCE_CLAIM",
    entityId: id,
    amount: settled.amountPaid,
    meta: { status: settled.status, claimed: parsed.data.amountClaimed, approved: settled.amountApproved },
  });
  return NextResponse.json({ ok: true });
}
