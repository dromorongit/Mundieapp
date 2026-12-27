import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/service";
import { createProfile } from "@/lib/profiles/service";

export async function POST(req: Request) {
  let user;
  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let body: {
    displayName?: string;
    username?: string;
    bio?: string;
    universityId?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { displayName, username, bio, universityId } = body;

  if (!displayName || String(displayName).trim().length === 0) {
    return NextResponse.json(
      { error: "Display name is required" },
      { status: 400 },
    );
  }
  if (!username || String(username).trim().length === 0) {
    return NextResponse.json({ error: "Username is required" }, { status: 400 });
  }

  try {
    const profile = await createProfile({
      userId: user.id,
      displayName: String(displayName),
      username: String(username),
      bio: bio ?? null,
      universityId: universityId ?? null,
    });

    return NextResponse.json({ profile }, { status: 200 });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "Profile already exists") {
        return NextResponse.json(
          { error: "Profile already exists" },
          { status: 409 },
        );
      }
      const pgError = error as Error & {
        code?: string;
        cause?: { code?: string };
      };
      if (pgError.code === "23505" || pgError.cause?.code === "23505") {
        return NextResponse.json(
          { error: "Username is already taken" },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json(
      { error: "Failed to create profile" },
      { status: 500 },
    );
  }
}
