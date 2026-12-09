import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, readJson, requireAnGroupAccess } from "@/lib/an-group-access";
import { voidSchema } from "@/lib/validation/an-group";
import { anEntryOwner, voidAnEntry } from "@/lib/repo/an-group";

// Entries are never deleted or edited: a wrong one is voided with a reason
// (it stays on file but no longer counts) and entered again correctly.
export async function PATCH(req: Request, ctx: RouteContext<"/api/an-group/expenses/[id]">) {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const { id } = await ctx.params;
  // The Marketing Officer may void only an expense they recorded.
  if (session.role !== "ADMIN" && (await anEntryOwner("an_expenses", id)) !== session.id) {
    return NextResponse.json({ error: "Entry not found, or it was already voided." }, { status: 404 });
  }
  const parsed = voidSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  const amount = await voidAnEntry("an_expenses", id, parsed.data.reason, session.id);
  if (amount === null) {
    return NextResponse.json({ error: "Entry not found, or it was already voided." }, { status: 404 });
  }
  await logAudit({ userId: session.id, action: "AN_EXPENSE_VOIDED", entity: "an_expense", entityId: id, amount, meta: { reason: parsed.data.reason } });
  return NextResponse.json({ ok: true });
}
