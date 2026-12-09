import { z } from "zod";
import {
  BUSINESSES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  STRATEGY_CATEGORIES,
  STRATEGY_PRIORITIES,
  STRATEGY_REVIEW_STATUSES,
} from "../repo/marketing-workspace";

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

export const strategySchema = z.object({
  title: z.string().trim().min(3, "Give the strategy a short title.").max(200),
  business: z.enum(BUSINESSES),
  category: z.enum(STRATEGY_CATEGORIES),
  details: z.string().trim().min(10, "Describe the strategy: what to do and how.").max(5000),
  expectedResult: optText(1000),
  // "250,000" is accepted.
  estimatedBudget: z
    .preprocess(
      (v) => (typeof v === "string" ? v.replace(/[,\s]/g, "") : v),
      z
        .string()
        .regex(/^\d+(\.\d{1,2})?$/, "Invalid budget: use numbers only")
        .optional()
        .nullable()
        .or(z.literal(""))
    )
    .transform((v) => (v ? v : null)),
  priority: z.enum(STRATEGY_PRIORITIES),
});

/** PATCH body: the author edits or withdraws; an Admin reviews. */
export const strategyActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("edit"), strategy: strategySchema }),
  z.object({ action: z.literal("withdraw") }),
  z.object({
    action: z.literal("review"),
    status: z.enum(STRATEGY_REVIEW_STATUSES),
    response: optText(3000),
  }),
]);

export const leadSchema = z.object({
  name: z.string().trim().min(2, "Write the person's or company's name.").max(200),
  organization: optText(200),
  phone: optText(40),
  email: z
    .string()
    .trim()
    .email("Invalid email")
    .max(200)
    .optional()
    .nullable()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
  location: optText(200),
  business: z.enum(BUSINESSES),
  interest: optText(300),
  source: z.enum(LEAD_SOURCES),
  status: z.enum(LEAD_STATUSES),
  nextFollowUp: optDate,
  lastContact: optDate,
  notes: optText(3000),
});
