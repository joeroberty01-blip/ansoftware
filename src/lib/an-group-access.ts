import { NextResponse } from "next/server";
import { getCurrentUser } from "./auth";
import type { SessionUser } from "./types";

/** AN Group's books are Admin-only for now. */
export async function requireAnGroupAdmin(): Promise<
  { session: SessionUser; error?: undefined } | { error: NextResponse; session?: undefined }
> {
  const session = await getCurrentUser();
  if (!session) {
    return { error: NextResponse.json({ error: "Please sign in first." }, { status: 401 }) };
  }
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
