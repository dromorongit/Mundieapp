import { NextResponse } from "next/server";
import { requireAuth, checkRateLimit } from "@/lib/auth/service";
import { createPost, listPostsByUser, PostError } from "@/lib/posts/service";

export const runtime = "nodejs";

// 20 posts per 15-minute window per account.
const POST_RATE_LIMIT = 20;

export async function GET(req: Request) {
  try {
    await requireAuth();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId") ?? undefined;
  const cursor = searchParams.get("cursor") ?? undefined;
  const limitRaw = searchParams.get("limit");

  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  let limit: number | undefined;
  if (limitRaw != null) {
    limit = Number(limitRaw);
    if (!Number.isFinite(limit) || limit < 1) {
      return NextResponse.json({ error: "Invalid limit" }, { status: 400 });
    }
  }

  try {
    const result = await listPostsByUser({ userId, cursor, limit });
    return NextResponse.json({
      posts: result.posts,
      nextCursor: result.nextCursor,
    });
  } catch (error) {
    if (error instanceof PostError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to list posts" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(`user:${user.id}`, "post", POST_RATE_LIMIT);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again later." },
      { status: 429 },
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
  }

  const content = formData.get("content");
  const file = formData.get("file");

  const imageFile =
    file instanceof File && file.size > 0
      ? {
          buffer: Buffer.from(await file.arrayBuffer()),
          contentType: file.type ?? undefined,
          size: file.size,
          name: file.name,
        }
      : null;

  try {
    const post = await createPost({
      authorId: user.id,
      content: typeof content === "string" ? content : null,
      imageFile,
    });
    return NextResponse.json({ post }, { status: 201 });
  } catch (error) {
    if (error instanceof PostError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to create post" }, { status: 500 });
  }
}
