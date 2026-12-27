import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/service";
import { getProfileByUsername } from "@/lib/profiles/service";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ username: string }> },
) {
  try {
    await requireAuth();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { username } = await params;

  const data = await getProfileByUsername(username);
  if (!data) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  return NextResponse.json(data);
}
