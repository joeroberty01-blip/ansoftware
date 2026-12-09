import { NextResponse } from "next/server";
import { requireMarketing } from "@/lib/marketing-access";
import { listLeadLinkOptions } from "@/lib/repo/marketing-workspace";

// Names only, for "this lead became patient X / client Y".
export async function GET() {
  const { session, error } = await requireMarketing();
  if (!session) return error;
  return NextResponse.json(await listLeadLinkOptions());
}
