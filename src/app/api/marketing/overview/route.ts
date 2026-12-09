import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { assertMarketingAccess } from "@/lib/permissions";
import { countPostsThisMonth, getPostsByPlatform } from "@/lib/repo/marketing";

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

  const [postsThisMonth, postsByPlatform] = await Promise.all([
    countPostsThisMonth(),
    getPostsByPlatform(),
  ]);

  return NextResponse.json({ postsThisMonth, postsByPlatform });
}
