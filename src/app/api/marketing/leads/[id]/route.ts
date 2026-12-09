import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, readBody, requireMarketing } from "@/lib/marketing-access";
import { leadSchema } from "@/lib/validation/marketing-workspace";
import { getLead, getLeadStatus, updateLead } from "@/lib/repo/marketing-workspace";

export async function GET(_req: Request, ctx: RouteContext<"/api/marketing/leads/[id]">) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const lead = await getLead((await ctx.params).id);
  if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  return NextResponse.json({ lead });
}

// Leads are never deleted: one that goes nowhere is marked Not interested.
export async function PATCH(req: Request, ctx: RouteContext<"/api/marketing/leads/[id]">) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const { id } = await ctx.params;
  const before = await getLeadStatus(id);
  if (!before) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  const parsed = leadSchema.safeParse(await readBody(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  await updateLead(id, parsed.data);
  await logAudit({
    userId: session.id,
    action: before !== parsed.data.status ? "MARKETING_LEAD_STATUS_CHANGED" : "MARKETING_LEAD_UPDATED",
    entity: "marketing_lead",
    entityId: id,
    meta: before !== parsed.data.status ? { from: before, to: parsed.data.status } : null,
  });
  return NextResponse.json({ ok: true });
}
