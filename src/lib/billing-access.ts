import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser } from "./auth";
import { userCanAccessBilling } from "./permissions";

/** Admin, Accountant or front desk (the same people who can open Billing). */
export async function billingUser() {
  const user = await getCurrentUser();
  if (!user) return { user: null, error: NextResponse.json({ error: "Please sign in first." }, { status: 401 }) };
  if (!(await userCanAccessBilling(user))) {
    return { user: null, error: NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 }) };
  }
  return { user, error: null };
}
