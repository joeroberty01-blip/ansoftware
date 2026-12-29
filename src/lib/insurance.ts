// Afya Insurance: patients who hold health cover, and the claims sent to their insurer.
// Shared by the server (validation, repo) and the page.

export const RELATIONSHIPS = ["SELF", "SPOUSE", "CHILD", "PARENT", "OTHER"] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];
export const RELATIONSHIP_LABELS: Record<Relationship, string> = {
  SELF: "Patient is the member",
  SPOUSE: "Spouse of the member",
  CHILD: "Child of the member",
  PARENT: "Parent of the member",
  OTHER: "Other dependant",
};

export const COVER_STATUSES = ["ACTIVE", "SUSPENDED", "ENDED"] as const;
export type CoverStatus = (typeof COVER_STATUSES)[number];
export const COVER_STATUS_LABELS: Record<CoverStatus, string> = {
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
  ENDED: "Ended",
};

export const CLAIM_STATUSES = ["DRAFT", "SUBMITTED", "APPROVED", "PARTLY_PAID", "PAID", "REJECTED", "CANCELLED"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];
export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Sent to insurer",
  APPROVED: "Approved, not paid",
  PARTLY_PAID: "Partly paid",
  PAID: "Paid",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};
export const CLAIM_STATUS_STYLES: Record<ClaimStatus, string> = {
  DRAFT: "bg-zinc-100 text-zinc-700",
  SUBMITTED: "bg-blue-100 text-blue-700",
  APPROVED: "bg-amber-100 text-amber-800",
  PARTLY_PAID: "bg-orange-100 text-orange-700",
  PAID: "bg-green-100 text-green-700",
  REJECTED: "bg-red-100 text-red-700",
  CANCELLED: "bg-zinc-100 text-zinc-400",
};

/** Claims whose money has been agreed: they can be paid in full or in parts. */
const SETTLED: ClaimStatus[] = ["APPROVED", "PARTLY_PAID", "PAID"];

export type CoverState = "VALID" | "EXPIRING" | "EXPIRED" | "SUSPENDED" | "ENDED";

/** Is the cover usable today? "Expiring" means it ends within 30 days. */
export function coverState(c: { status: CoverStatus; valid_to: string | null }, today: string): CoverState {
  if (c.status === "ENDED") return "ENDED";
  if (c.status === "SUSPENDED") return "SUSPENDED";
  if (!c.valid_to) return "VALID";
  if (c.valid_to < today) return "EXPIRED";
  const soon = new Date(`${today}T00:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 30);
  return c.valid_to <= soon.toISOString().slice(0, 10) ? "EXPIRING" : "VALID";
}

export const COVER_STATE_LABELS: Record<CoverState, { text: string; cls: string }> = {
  VALID: { text: "Valid", cls: "bg-green-100 text-green-700" },
  EXPIRING: { text: "Ends soon", cls: "bg-amber-100 text-amber-800" },
  EXPIRED: { text: "Expired", cls: "bg-red-100 text-red-700" },
  SUSPENDED: { text: "Suspended", cls: "bg-orange-100 text-orange-700" },
  ENDED: { text: "Ended", cls: "bg-zinc-100 text-zinc-500" },
};

const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

/**
 * Makes a claim's status, amounts and dates agree with each other, so the
 * books stay straight whatever the form sent: money received decides
 * Approved / Partly paid / Paid; dates default to today when a step happens.
 */
export function settleClaim(
  input: {
    status: ClaimStatus;
    amountClaimed: string;
    amountApproved: string;
    amountPaid: string;
    submittedOn: string;
    decidedOn: string;
    paidOn: string;
  },
  today: string
):
  | {
      ok: true;
      status: ClaimStatus;
      amountApproved: string | null;
      amountPaid: string;
      submittedOn: string | null;
      decidedOn: string | null;
      paidOn: string | null;
    }
  | { ok: false; error: string } {
  const claimed = Number(input.amountClaimed);
  let approved: number | null = input.amountApproved ? Number(input.amountApproved) : null;
  let paid = input.amountPaid ? Number(input.amountPaid) : 0;
  let status = input.status;
  const settled = SETTLED.includes(status);

  if (settled) {
    if (approved === null) approved = claimed;
    if (status === "PAID" && paid === 0) paid = approved;
    if (paid > approved + 0.001) return { ok: false, error: "The amount received can't be more than the approved amount." };
    status = paid <= 0 ? "APPROVED" : paid >= approved - 0.001 ? "PAID" : "PARTLY_PAID";
  } else if (paid > 0) {
    return { ok: false, error: "Money has been received, so choose Approved, Partly paid or Paid." };
  }

  const submitted = status !== "DRAFT" && status !== "CANCELLED";
  const decided = SETTLED.includes(status) || status === "REJECTED";
  return {
    ok: true,
    status,
    amountApproved: approved === null ? null : money(approved),
    amountPaid: money(paid),
    submittedOn: input.submittedOn || (submitted ? today : null),
    decidedOn: input.decidedOn || (decided ? today : null),
    paidOn: paid > 0 ? input.paidOn || today : null,
  };
}
