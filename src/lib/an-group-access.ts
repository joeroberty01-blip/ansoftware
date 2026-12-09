import { NextResponse } from "next/server";
import { getCurrentUser } from "./auth";
import { assertMarketingAccess } from "./permissions";
import type { SessionUser } from "./types";

/** AN Group's books: Admins and the Marketing Officer. */
export async function requireAnGroupAccess(): Promise<
  { session: SessionUser; error?: undefined } | { error: NextResponse; session?: undefined }
> {
  const session = await getCurrentUser();
  const denied = await assertMarketingAccess(session);
  if (denied || !session) return { error: denied ?? NextResponse.json({ error: "Please sign in first." }, { status: 401 }) };
  return { session };
}

/**
 * Company money in AN Group (income, profit, the overview, every expense):
 * Admins only. The Marketing Officer sees tenders and clients, and only the
 * expenses they recorded themselves.
 */
export async function requireAnGroupAdmin(): Promise<
  { session: SessionUser; error?: undefined } | { error: NextResponse; session?: undefined }
> {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return { error };
  if (session.role !== "ADMIN") {
    return { error: NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 }) };
  }
  return { session };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

/** Month as "YYYY-MM" from ?month=, defaulting to this month in Dar es Salaam. */
export function monthParam(req: Request): string {
  const m = new URL(req.url).searchParams.get("month");
  if (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return m;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date()).slice(0, 7);
}
