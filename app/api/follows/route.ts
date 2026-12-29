import { NextResponse } from "next/server";
import { requireAuth, checkRateLimit } from "@/lib/auth/service";
import { followUser, GraphError } from "@/lib/graph/service";

const FOLLOW_RATE_LIMIT = 20;

export async function POST(req: Request) {
  let user;
  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(`user:${user.id}`, "follow", FOLLOW_RATE_LIMIT);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again later." },
      { status: 429 },
    );
  }

  let body: { followingId: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { followingId } = body;
  if (!followingId || typeof followingId !== "string") {
    return NextResponse.json({ error: "followingId is required" }, { status: 400 });
  }

  try {
    const result = await followUser(user.id, followingId);
    return NextResponse.json({ follow: result }, { status: 201 });
  } catch (error) {
    if (error instanceof GraphError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to follow user" }, { status: 500 });
  }
}
