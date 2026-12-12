import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { workReportCommentSchema } from "@/lib/validation/work-reports";
import { commentOnWorkReport } from "@/lib/repo/work-reports";

/** Admin's comment on someone's report. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/work-reports/[id]">) {
  const session = await getCurrentUser();
  if (!session) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "You don't have permission to do this." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  }
  const parsed = workReportCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, { status: 400 });
  }
  const { id } = await ctx.params;
  const ok = await commentOnWorkReport(id, parsed.data.comment, session.id);
  if (!ok) return NextResponse.json({ error: "Report not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
