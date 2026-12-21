import { NextResponse, after } from "next/server";
import { alertNewLead } from "@/lib/admin-alerts";
import { logAudit } from "@/lib/audit";
import { badRequest, readBody, requireMarketing } from "@/lib/marketing-access";
import { leadSchema } from "@/lib/validation/marketing-workspace";
import { createLead, listLeads } from "@/lib/repo/marketing-workspace";

// ?business=AFYA_NYUMBANI (home care) or AN_GROUP: that business's leads plus those for both.
export async function GET(req: Request) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const b = new URL(req.url).searchParams.get("business");
  const business = b === "AFYA_NYUMBANI" || b === "AN_GROUP" ? b : null;
  return NextResponse.json({ leads: await listLeads(business) });
}

export async function POST(req: Request) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const parsed = leadSchema.safeParse(await readBody(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  const id = await createLead(parsed.data, session.id);
  await logAudit({ userId: session.id, action: "MARKETING_LEAD_CREATED", entity: "marketing_lead", entityId: id, meta: { source: parsed.data.source } });
  after(() => alertNewLead({ id, ...parsed.data }, session.id));
  return NextResponse.json({ id }, { status: 201 });
}
