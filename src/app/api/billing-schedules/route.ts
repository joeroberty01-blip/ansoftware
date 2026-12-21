import { NextResponse } from "next/server";
import { billingUser } from "@/lib/billing-access";
import { eatToday } from "@/lib/work-report-periods";
import { billingScheduleSchema, paymentInstructionsSchema } from "@/lib/validation/billing-schedules";
import {
  createBillingSchedule,
  getPaymentInstructions,
  listBillingSchedules,
  listRecentAutoInvoices,
  setPaymentInstructions,
} from "@/lib/repo/billing-schedules";
import { mailConfigured } from "@/lib/mail";
import { smsConfigured } from "@/lib/sms";

/** Schedules, recent automatic invoices, payment instructions and what's set up. */
export async function GET() {
  const { user, error } = await billingUser();
  if (!user) return error;
  const [schedules, invoices, paymentInstructions] = await Promise.all([
    listBillingSchedules(),
    listRecentAutoInvoices(),
    getPaymentInstructions(),
  ]);
  return NextResponse.json({
    schedules,
    invoices,
    paymentInstructions,
    channels: { email: mailConfigured(), sms: smsConfigured() },
  });
}

export async function POST(req: Request) {
  const { user, error } = await billingUser();
  if (!user) return error;
  const body = await req.json().catch(() => null);
  const parsed = billingScheduleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, { status: 400 });
  }
  if (parsed.data.nextInvoiceDate < eatToday()) {
    return NextResponse.json(
      { error: "The invoice date has passed. Choose today or a later date, so the client isn't billed for missed windows." },
      { status: 400 }
    );
  }
  try {
    const id = await createBillingSchedule(parsed.data, user.id);
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    if ((err as { code?: string }).code === "23503") {
      return NextResponse.json({ error: "Client not found." }, { status: 400 });
    }
    throw err;
  }
}

/** Saves the payment instructions added to every invoice message. */
export async function PUT(req: Request) {
  const { user, error } = await billingUser();
  if (!user) return error;
  const parsed = paymentInstructionsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, { status: 400 });
  }
  await setPaymentInstructions(parsed.data.paymentInstructions);
  return NextResponse.json({ ok: true });
}

