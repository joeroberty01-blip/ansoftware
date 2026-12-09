import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, readJson, requireAnGroupAccess } from "@/lib/an-group-access";
import { tenderSchema } from "@/lib/validation/an-group";
import { createTender, listTenderPeople, listTenders, replaceTenderItems } from "@/lib/repo/an-tenders";
import { findUserById } from "@/lib/repo/users";

export async function GET() {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const [tenders, people] = await Promise.all([listTenders(), listTenderPeople()]);
  return NextResponse.json({ tenders, people });
}

export async function POST(req: Request) {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const parsed = tenderSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  if (parsed.data.responsibleUserId && !(await findUserById(parsed.data.responsibleUserId))) {
    return badRequest("The person in charge wasn't found.");
  }
  const id = await createTender(parsed.data, session.id);
  if (parsed.data.items?.length) await replaceTenderItems(id, parsed.data.items, session.id);
  await logAudit({ userId: session.id, action: "AN_TENDER_CREATED", entity: "an_tender", entityId: id, meta: { status: parsed.data.status, items: parsed.data.items?.length ?? 0 } });
  return NextResponse.json({ id }, { status: 201 });
}
