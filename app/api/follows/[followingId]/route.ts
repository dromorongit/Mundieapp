import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/service";
import { unfollowUser, GraphError } from "@/lib/graph/service";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ followingId: string }> },
) {
  let user;
  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { followingId } = await params;

  try {
    await unfollowUser(user.id, followingId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof GraphError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to unfollow user" }, { status: 500 });
  }
}
