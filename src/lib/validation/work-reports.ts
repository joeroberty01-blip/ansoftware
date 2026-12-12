import { z } from "zod";
import { PERIOD_TYPES } from "../work-report-periods";

const optText = z
  .string()
  .trim()
  .max(5000, "Keep each part under 5,000 characters.")
  .optional()
  .transform((v) => (v ? v : null));

export const workReportSchema = z.object({
  periodType: z.enum(PERIOD_TYPES),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the period."),
  achievements: z
    .string()
    .trim()
    .min(10, "Write what you did and the results (at least a sentence).")
    .max(5000, "Keep each part under 5,000 characters."),
  challenges: optText,
  nextPlans: optText,
  supportNeeded: optText,
});

export const workReportCommentSchema = z.object({
  comment: z.string().trim().max(3000, "Keep the comment under 3,000 characters."),
});
