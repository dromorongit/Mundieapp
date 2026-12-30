import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/service";
import { getPeopleAtUniversity, GraphError } from "@/lib/graph/service";

export async function GET(req: Request) {
  let user;
  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const cursor = searchParams.get("cursor") ?? undefined;
  const limitRaw = searchParams.get("limit");
  let limit: number | undefined;
  if (limitRaw != null) {
    limit = Number(limitRaw);
    if (!Number.isFinite(limit) || limit < 1) {
      return NextResponse.json({ error: "Invalid limit" }, { status: 400 });
    }
  }

  try {
    const result = await getPeopleAtUniversity({
      userId: user.id,
      cursor,
      limit,
    });
    return NextResponse.json({ users: result.users, nextCursor: result.nextCursor });
  } catch (error) {
    if (error instanceof GraphError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Failed to load people at your university" },
      { status: 500 },
    );
  }
}
