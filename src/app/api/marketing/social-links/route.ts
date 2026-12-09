import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { assertMarketingAccess } from "@/lib/permissions";
import { socialLinksSchema } from "@/lib/validation/marketing";
import { getSocialLinks, setSocialLinks } from "@/lib/repo/marketing";

export async function GET() {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json(
      { error: "Please sign in first." },
      { status: 401 }
    );
  }
  // Admin or the Marketing Officer.
  const denied = await assertMarketingAccess(session);
  if (denied) return denied;

  const links = await getSocialLinks();
  return NextResponse.json({ links });
}

export async function PUT(req: Request) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json(
      { error: "Please sign in first." },
      { status: 401 }
    );
  }
  // Admin or the Marketing Officer.
  const denied = await assertMarketingAccess(session);
  if (denied) return denied;

  const body = await req.json();
  const parsed = socialLinksSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid data" },
      { status: 400 }
    );
  }

  await setSocialLinks(parsed.data);
  const links = await getSocialLinks();
  return NextResponse.json({ links });
}
