import { z } from "zod";
import { BILLING_CYCLES } from "../billing-cycles";

export const billingScheduleSchema = z.object({
  clientId: z.string().min(1, "Choose the client"),
  description: z.string().trim().min(2, "Describe the service, e.g. Home care 12 hrs").max(200),
  amount: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter the amount in TZS, e.g. 1500000")
    .refine((v) => Number(v) > 0, "The amount must be more than zero"),
  applyVat: z.boolean().default(false),
  cycle: z.enum(BILLING_CYCLES),
  nextInvoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the invoice date"),
  daysToPay: z.number().int().min(0, "Days to pay can't be negative").max(90, "At most 90 days to pay"),
  sendEmail: z.boolean().default(true),
  sendSms: z.boolean().default(true),
});

export const billingScheduleUpdateSchema = billingScheduleSchema.extend({ active: z.boolean() });

export const paymentInstructionsSchema = z.object({
  paymentInstructions: z.string().max(400, "Keep it under 400 characters"),
});
