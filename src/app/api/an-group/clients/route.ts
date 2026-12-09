import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, readJson, requireAnGroupAccess } from "@/lib/an-group-access";
import { anClientSchema } from "@/lib/validation/an-group";
import { anTenderExists, createAnClient, listAnClients } from "@/lib/repo/an-group";

export async function GET() {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const clients = await listAnClients();
  // What each client has paid us is company money: Admins only.
  if (session.role !== "ADMIN") {
    return NextResponse.json({ clients: clients.map((c) => ({ ...c, income_total: null, last_payment: null })) });
  }
  return NextResponse.json({ clients });
}

export async function POST(req: Request) {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const parsed = anClientSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  if (parsed.data.tenderId && !(await anTenderExists(parsed.data.tenderId))) return badRequest("That tender wasn't found.");
  const id = await createAnClient(parsed.data, session.id);
  await logAudit({ userId: session.id, action: "AN_CLIENT_CREATED", entity: "an_client", entityId: id });
  return NextResponse.json({ id }, { status: 201 });
}
