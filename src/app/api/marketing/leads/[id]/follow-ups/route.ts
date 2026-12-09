import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, readBody, requireMarketing } from "@/lib/marketing-access";
import { followUpSchema } from "@/lib/validation/marketing-workspace";
import { addLeadFollowUp, getLeadStatus, listLeadFollowUps } from "@/lib/repo/marketing-workspace";

// Every call, WhatsApp or visit to a lead. Kept for good: never edited or deleted.
export async function GET(_req: Request, ctx: RouteContext<"/api/marketing/leads/[id]/follow-ups">) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const { id } = await ctx.params;
  if (!(await getLeadStatus(id))) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  return NextResponse.json({ followUps: await listLeadFollowUps(id) });
}

export async function POST(req: Request, ctx: RouteContext<"/api/marketing/leads/[id]/follow-ups">) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const { id } = await ctx.params;
  const before = await getLeadStatus(id);
  if (!before) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  const parsed = followUpSchema.safeParse(await readBody(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  const followUpId = await addLeadFollowUp(id, parsed.data, session.id);
  await logAudit({
    userId: session.id,
    action: "MARKETING_LEAD_FOLLOWED_UP",
    entity: "marketing_lead",
    entityId: id,
    meta: { followUpId, method: parsed.data.method, statusBefore: before },
  });
  return NextResponse.json({ id: followUpId }, { status: 201 });
}
