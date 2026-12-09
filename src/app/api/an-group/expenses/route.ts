import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, monthParam, readJson, requireAnGroupAccess } from "@/lib/an-group-access";
import { anExpenseSchema } from "@/lib/validation/an-group";
import { anClientExists, anTenderExists, createAnExpense, listAnExpenses } from "@/lib/repo/an-group";

export async function GET(req: Request) {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const month = monthParam(req);
  // Admins see every expense; the Marketing Officer only their own.
  const ownerId = session.role === "ADMIN" ? null : session.id;
  return NextResponse.json({ month, entries: await listAnExpenses(month, ownerId) });
}

export async function POST(req: Request) {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  const parsed = anExpenseSchema.safeParse(await readJson(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  if (parsed.data.clientId && !(await anClientExists(parsed.data.clientId))) return badRequest("That client wasn't found.");
  if (parsed.data.tenderId && !(await anTenderExists(parsed.data.tenderId))) return badRequest("That tender wasn't found.");
  const id = await createAnExpense(parsed.data, session.id);
  await logAudit({ userId: session.id, action: "AN_EXPENSE_CREATED", entity: "an_expense", entityId: id, amount: parsed.data.amount });
  return NextResponse.json({ id }, { status: 201 });
}
