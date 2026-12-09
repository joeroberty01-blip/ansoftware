import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, monthParam, readJson, requireAnGroupAccess } from "@/lib/an-group-access";
import { anIncomeSchema } from "@/lib/validation/an-group";
import { anClientExists, createAnIncome, listAnIncome } from "@/lib/repo/an-group";

export async function GET(req: Request) {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const month = monthParam(req);
  return NextResponse.json({ month, entries: await listAnIncome(month) });
}

export async function POST(req: Request) {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const parsed = anIncomeSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  if (parsed.data.clientId && !(await anClientExists(parsed.data.clientId))) return badRequest("That client wasn't found.");
  const id = await createAnIncome(parsed.data, session.id);
  await logAudit({ userId: session.id, action: "AN_INCOME_CREATED", entity: "an_income", entityId: id, amount: parsed.data.amount });
  return NextResponse.json({ id }, { status: 201 });
}
