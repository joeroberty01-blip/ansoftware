import { NextResponse } from "next/server";
import { billingUser } from "@/lib/billing-access";
import { eatToday } from "@/lib/work-report-periods";
import { billingScheduleUpdateSchema } from "@/lib/validation/billing-schedules";
import { deleteBillingSchedule, updateBillingSchedule } from "@/lib/repo/billing-schedules";

/** Edit, pause or resume a schedule. */
export async function PUT(req: Request, ctx: RouteContext<"/api/billing-schedules/[id]">) {
  const { user, error } = await billingUser();
  if (!user) return error;
  const parsed = billingScheduleUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, { status: 400 });
  }
  if (parsed.data.active && parsed.data.nextInvoiceDate < eatToday()) {
    return NextResponse.json(
      { error: "The invoice date has passed. Choose today or a later date, so the client isn't billed for missed windows." },
      { status: 400 }
    );
  }
  const { id } = await ctx.params;
  const ok = await updateBillingSchedule(id, parsed.data);
  if (!ok) return NextResponse.json({ error: "Schedule not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** Stops future invoices. Invoices already made are kept. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/billing-schedules/[id]">) {
  const { user, error } = await billingUser();
  if (!user) return error;
  const { id } = await ctx.params;
  const ok = await deleteBillingSchedule(id);
  if (!ok) return NextResponse.json({ error: "Schedule not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
