import { NextResponse } from "next/server";
import { monthParam, requireAnGroupAccess } from "@/lib/an-group-access";
import { getAnOverview } from "@/lib/repo/an-group";

export async function GET(req: Request) {
  const { session, error } = await requireAnGroupAccess();
  if (!session) return error;
  return NextResponse.json(await getAnOverview(monthParam(req)));
}
