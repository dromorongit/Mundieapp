import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/service";
import { MediaError, uploadAvatar } from "@/lib/media/service";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let user;
  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Avatar file is required" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const result = await uploadAvatar(user.id, {
      buffer,
      contentType: file.type ?? undefined,
      size: file.size,
      name: file.name,
    });
    return NextResponse.json(
      { key: result.key, url: result.url },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof MediaError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to upload avatar" }, { status: 500 });
  }
}
