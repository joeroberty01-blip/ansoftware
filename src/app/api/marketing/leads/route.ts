import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, readBody, requireMarketing } from "@/lib/marketing-access";
import { leadSchema } from "@/lib/validation/marketing-workspace";
import { createLead, listLeads } from "@/lib/repo/marketing-workspace";

export async function GET() {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  return NextResponse.json({ leads: await listLeads() });
}

export async function POST(req: Request) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const parsed = leadSchema.safeParse(await readBody(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  const id = await createLead(parsed.data, session.id);
  await logAudit({ userId: session.id, action: "MARKETING_LEAD_CREATED", entity: "marketing_lead", entityId: id, meta: { source: parsed.data.source } });
  return NextResponse.json({ id }, { status: 201 });
}
