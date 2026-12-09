import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, readBody, requireMarketing } from "@/lib/marketing-access";
import { strategySchema } from "@/lib/validation/marketing-workspace";
import { createStrategy, listStrategies } from "@/lib/repo/marketing-workspace";

export async function GET() {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  return NextResponse.json({ strategies: await listStrategies(), isAdmin: session.role === "ADMIN", userId: session.id });
}

export async function POST(req: Request) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const parsed = strategySchema.safeParse(await readBody(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  const id = await createStrategy(parsed.data, session.id);
  await logAudit({ userId: session.id, action: "MARKETING_STRATEGY_SUBMITTED", entity: "marketing_strategy", entityId: id });
  return NextResponse.json({ id }, { status: 201 });
}
