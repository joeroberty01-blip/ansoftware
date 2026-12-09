import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, readBody, requireMarketing } from "@/lib/marketing-access";
import { convertSchema } from "@/lib/validation/marketing-workspace";
import {
  convertLeadToAnClient,
  convertLeadToPatient,
  createAnClientFromLead,
  getLeadStatus,
} from "@/lib/repo/marketing-workspace";

/** The lead became a patient (home care) or an AN Group client. */
export async function POST(req: Request, ctx: RouteContext<"/api/marketing/leads/[id]/convert">) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const { id } = await ctx.params;
  if (!(await getLeadStatus(id))) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  const parsed = convertSchema.safeParse(await readBody(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  const d = parsed.data;

  let linked: Record<string, string>;
  if (d.kind === "patient") {
    if (!(await convertLeadToPatient(id, d.patientId))) return badRequest("Patient not found.");
    linked = { patientId: d.patientId };
  } else if (d.kind === "an_client") {
    if (!(await convertLeadToAnClient(id, d.anClientId))) return badRequest("Client not found.");
    linked = { anClientId: d.anClientId };
  } else {
    const clientId = await createAnClientFromLead(id, d.clientType, session.id);
    if (!clientId) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    await logAudit({ userId: session.id, action: "AN_CLIENT_CREATED", entity: "an_client", entityId: clientId, meta: { fromLead: id } });
    linked = { anClientId: clientId, created: "yes" };
  }
  await logAudit({ userId: session.id, action: "MARKETING_LEAD_CONVERTED", entity: "marketing_lead", entityId: id, meta: linked });
  return NextResponse.json({ ok: true, ...linked });
}
