import { z } from "zod";
import { DELIVERY_STATUSES, TENDER_PAYMENT_STATUSES, TENDER_STATUSES } from "../repo/an-tenders";
import {
  CLIENT_BILLING,
  CLIENT_STATUSES,
  CLIENT_TYPES,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
} from "../repo/an-group";

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));
const optDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date")
  .optional()
  .nullable()
  .or(z.literal(""))
  .transform((v) => (v ? v : null));
// Amounts may be typed with thousands separators: "12,500,000".
const optMoney = (label: string) =>
  z
    .preprocess(
      (v) => (typeof v === "string" ? v.replace(/[,\s]/g, "") : v),
      z
        .string()
        .regex(/^\d+(\.\d{1,2})?$/, `Invalid ${label}: use numbers only`)
        .optional()
        .nullable()
        .or(z.literal(""))
    )
    .transform((v) => (v ? v : null));

// Quantity or price on a proforma line; 0 is allowed (an item quoted but not taken).
const lineNumber = (label: string) =>
  z.preprocess(
    (v) => (typeof v === "number" ? String(v) : typeof v === "string" ? v.replace(/[,\s]/g, "") : v),
    z.string({ message: `Write the ${label}.` }).regex(/^\d+(\.\d{1,2})?$/, `Invalid ${label}: use numbers only`)
  );

export const tenderItemSchema = z.object({
  item: z.string().trim().min(1, "Every item line needs a name.").max(300),
  unit: optText(50),
  quantity: lineNumber("quantity"),
  unitPrice: lineNumber("unit price"),
  remark: optText(300),
});

const optStatus = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .enum(values)
    .optional()
    .nullable()
    .or(z.literal(""))
    .transform((v) => (v ? v : null));

export const tenderSchema = z
  .object({
    tenderNumber: optText(100),
    title: z.string().trim().min(2, "Write the tender title.").max(300),
    procuringEntity: z.string().trim().min(2, "Write who issued the tender.").max(200),
    category: optText(100),
    source: optText(200),
    publishedDate: optDate,
    deadlineDate: optDate,
    deadlineTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/, "Invalid time")
      .optional()
      .nullable()
      .or(z.literal(""))
      .transform((v) => (v ? v : null)),
    tenderSecurity: optMoney("tender security"),
    bidAmount: optMoney("bid amount"),
    contractValue: optMoney("contract value"),
    status: z.enum(TENDER_STATUSES),
    deliveryStatus: optStatus(DELIVERY_STATUSES),
    paymentStatus: optStatus(TENDER_PAYMENT_STATUSES),
    // Left out = keep the tender's items as they are.
    items: z.array(tenderItemSchema).max(500, "Too many item lines.").optional(),
    submittedAt: optDate,
    resultDate: optDate,
    responsibleUserId: optText(100),
    contact: optText(300),
    notes: optText(2000),
  });

export type TenderBody = z.infer<typeof tenderSchema>;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date");
const money = (label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/[,\s]/g, "") : v),
    z
      .string({ message: `Write the ${label}.` })
      .regex(/^\d+(\.\d{1,2})?$/, `Invalid ${label}: use numbers only`)
      .refine((v) => Number(v) > 0, `The ${label} must be more than 0.`)
  );

export const anClientSchema = z.object({
  name: z.string().trim().min(2, "Write the client's name.").max(200),
  clientType: z.enum(CLIENT_TYPES),
  contactPerson: optText(200),
  phone: optText(50),
  email: optText(200),
  location: optText(300),
  services: optText(500),
  billing: z.enum(CLIENT_BILLING),
  rate: optMoney("rate"),
  startDate: optDate,
  endDate: optDate,
  status: z.enum(CLIENT_STATUSES),
  tenderId: optText(100),
  notes: optText(2000),
});

export const anIncomeSchema = z.object({
  clientId: optText(100),
  description: z.string().trim().min(2, "Write what the payment was for.").max(300),
  amount: money("amount"),
  receivedDate: date,
  paymentMethod: z.enum(PAYMENT_METHODS, { message: "Choose how it was paid." }),
  reference: optText(100),
});

export const anExpenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES, { message: "Choose a category." }),
  description: z.string().trim().min(2, "Write what the money was spent on.").max(300),
  amount: money("amount"),
  expenseDate: date,
  paymentMethod: z.enum(PAYMENT_METHODS, { message: "Choose how it was paid." }),
  reference: optText(100),
  clientId: optText(100),
  tenderId: optText(100),
});

export const voidSchema = z.object({
  reason: z.string().trim().min(3, "Write why this entry is being voided.").max(300),
});
