import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { badRequest, forbidden, readBody, requireMarketing } from "@/lib/marketing-access";
import { strategyActionSchema } from "@/lib/validation/marketing-workspace";
import {
  getStrategy,
  reviewStrategy,
  updateStrategyContent,
  withdrawStrategy,
} from "@/lib/repo/marketing-workspace";

// Strategies are never deleted: the author withdraws one, an Admin rejects one.
export async function PATCH(req: Request, ctx: RouteContext<"/api/marketing/strategies/[id]">) {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  const { id } = await ctx.params;
  const strategy = await getStrategy(id);
  if (!strategy) return NextResponse.json({ error: "Strategy not found." }, { status: 404 });
  const parsed = strategyActionSchema.safeParse(await readBody(req));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  const body = parsed.data;
  const isAuthor = strategy.created_by_id === session.id;

  if (body.action === "review") {
    if (session.role !== "ADMIN") return forbidden();
    if (!(await reviewStrategy(id, body.status, body.response, session.id))) {
      return badRequest("A withdrawn strategy can't be reviewed.");
    }
    await logAudit({
      userId: session.id,
      action: "MARKETING_STRATEGY_REVIEWED",
      entity: "marketing_strategy",
      entityId: id,
      meta: { from: strategy.status, to: body.status },
    });
    return NextResponse.json({ ok: true });
  }

  if (!isAuthor) return forbidden();
  if (body.action === "edit") {
    if (!(await updateStrategyContent(id, body.strategy))) {
      return badRequest("An Admin has already started on this strategy, so it can't be edited. Submit a new one.");
    }
    await logAudit({ userId: session.id, action: "MARKETING_STRATEGY_EDITED", entity: "marketing_strategy", entityId: id });
    return NextResponse.json({ ok: true });
  }
  if (!(await withdrawStrategy(id))) return badRequest("Only a strategy still waiting for review can be withdrawn.");
  await logAudit({ userId: session.id, action: "MARKETING_STRATEGY_WITHDRAWN", entity: "marketing_strategy", entityId: id });
  return NextResponse.json({ ok: true });
}
