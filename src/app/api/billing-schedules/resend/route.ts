import { NextResponse } from "next/server";
import { z } from "zod";
import { billingUser } from "@/lib/billing-access";
import { deliverInvoice } from "@/lib/auto-invoicing";

const schema = z.object({
  invoiceId: z.string().min(1),
  email: z.boolean(),
  sms: z.boolean(),
});

/** Sends an invoice again by email and/or SMS (e.g. after a failure or a fixed phone number). */
export async function POST(req: Request) {
  const { user, error } = await billingUser();
  if (!user) return error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.email && !parsed.data.sms)) {
    return NextResponse.json({ error: "Choose email or SMS." }, { status: 400 });
  }
  const result = await deliverInvoice(parsed.data.invoiceId, { email: parsed.data.email, sms: parsed.data.sms });
  return NextResponse.json(result);
}
