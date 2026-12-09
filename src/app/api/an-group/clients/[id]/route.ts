import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, readJson, requireAnGroupAccess } from "@/lib/an-group-access";
import { anClientSchema } from "@/lib/validation/an-group";
import { anTenderExists, getAnClientStatus, updateAnClient } from "@/lib/repo/an-group";

// Clients are never deleted: one that leaves is marked Ended.
export async function PATCH(req: Request, ctx: RouteContext<"/api/an-group/clients/[id]">) {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const { id } = await ctx.params;
  const before = await getAnClientStatus(id);
  if (!before) return NextResponse.json({ error: "Client not found." }, { status: 404 });
  const parsed = anClientSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  if (parsed.data.tenderId && !(await anTenderExists(parsed.data.tenderId))) return badRequest("That tender wasn't found.");
  await updateAnClient(id, parsed.data);
  await logAudit({
    userId: session.id,
    action: "AN_CLIENT_UPDATED",
    entity: "an_client",
    entityId: id,
    meta: before !== parsed.data.status ? { statusFrom: before, statusTo: parsed.data.status } : null,
  });
  return NextResponse.json({ ok: true });
}
