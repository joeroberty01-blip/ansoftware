import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, readJson, requireAnGroupAccess } from "@/lib/an-group-access";
import { tenderSchema } from "@/lib/validation/an-group";
import { getTender, updateTender } from "@/lib/repo/an-tenders";
import { findUserById } from "@/lib/repo/users";

// Tenders are never deleted: one we drop is marked Not bidding or Cancelled.
export async function PATCH(req: Request, ctx: RouteContext<"/api/an-group/tenders/[id]">) {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const { id } = await ctx.params;
  const before = await getTender(id);
  if (!before) return NextResponse.json({ error: "Tender not found." }, { status: 404 });
  const parsed = tenderSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  if (parsed.data.responsibleUserId && !(await findUserById(parsed.data.responsibleUserId))) {
    return badRequest("The person in charge wasn't found.");
  }
  await updateTender(id, parsed.data);
  const changed = before.status !== parsed.data.status;
  await logAudit({
    userId: session.id,
    action: changed ? "AN_TENDER_STATUS_CHANGED" : "AN_TENDER_UPDATED",
    entity: "an_tender",
    entityId: id,
    meta: changed ? { from: before.status, to: parsed.data.status } : null,
  });
  return NextResponse.json({ ok: true });
}
