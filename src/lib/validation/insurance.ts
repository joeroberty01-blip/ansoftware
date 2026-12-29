import { z } from "zod";
import { CLAIM_STATUSES, COVER_STATUSES, RELATIONSHIPS } from "../insurance";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date");
const optionalDay = day.or(z.literal(""));
const amount = z.string().trim().regex(/^\d+(\.\d{1,2})?$/, "Enter an amount in TZS, e.g. 250000");

export const coverSchema = z
  .object({
    patientId: z.string().min(1, "Choose the patient"),
    insurer: z.string().trim().min(2, "Enter the insurance company, e.g. NHIF").max(120),
    planName: z.string().trim().max(120),
    memberNumber: z.string().trim().min(2, "Enter the member / card number").max(60),
    policyHolder: z.string().trim().max(120),
    relationship: z.enum(RELATIONSHIPS),
    validFrom: optionalDay,
    validTo: optionalDay,
    status: z.enum(COVER_STATUSES),
    notes: z.string().trim().max(500),
  })
  .refine((d) => !d.validFrom || !d.validTo || d.validTo >= d.validFrom, {
    message: "The end date can't be before the start date",
    path: ["validTo"],
  });

export const claimSchema = z
  .object({
    coverId: z.string().min(1, "Choose the patient's insurance"),
    serviceDate: day,
    serviceDescription: z.string().trim().min(2, "Say what care this claim is for").max(300),
    amountClaimed: amount.refine((v) => Number(v) > 0, "The amount must be more than zero"),
    amountApproved: amount.or(z.literal("")),
    amountPaid: amount.or(z.literal("")),
    status: z.enum(CLAIM_STATUSES),
    submittedOn: optionalDay,
    decidedOn: optionalDay,
    paidOn: optionalDay,
    rejectionReason: z.string().trim().max(300),
    notes: z.string().trim().max(500),
  })
  .refine((d) => d.status !== "REJECTED" || d.rejectionReason.length > 0, {
    message: "Write the reason the insurer gave for rejecting it",
    path: ["rejectionReason"],
  });

export type CoverInput = z.infer<typeof coverSchema>;
export type ClaimInput = z.infer<typeof claimSchema>;
