import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listHomeSuggestions } from "@/lib/repo/attendance";

export const dynamic = "force-dynamic";

/** Admin: patients without a saved home, with the best check-in to use for it. */
export async function GET() {
  const session = await getCurrentUser();
  if (!session) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
  return NextResponse.json({ suggestions: await listHomeSuggestions() });
}
