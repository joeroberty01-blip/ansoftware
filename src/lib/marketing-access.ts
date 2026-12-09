import { NextResponse } from "next/server";
import { getCurrentUser } from "./auth";
import { assertMarketingAccess } from "./permissions";
import type { SessionUser } from "./types";

/** Marketing workspace routes: Admins and the Marketing Officer. */
export async function requireMarketing(): Promise<
  { session: SessionUser; error?: undefined } | { error: NextResponse; session?: undefined }
> {
  const session = await getCurrentUser();
  const denied = await assertMarketingAccess(session);
  if (denied || !session) return { error: denied ?? NextResponse.json({ error: "Please sign in first." }, { status: 401 }) };
  return { session };
}

export async function readBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

export const badRequest = (message: string) => NextResponse.json({ error: message }, { status: 400 });
export const forbidden = () => NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });

/** "YYYY-MM" from ?month=, defaulting to this month in Dar es Salaam. */
export function monthFrom(req: Request): string {
  const m = new URL(req.url).searchParams.get("month");
  if (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return m;
  return darMonth();
}

export function darMonth(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date()).slice(0, 7);
}
