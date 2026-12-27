import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/service";
import { avatarUrl } from "@/lib/media/r2";
import { getProfileByUserId, updateProfile } from "@/lib/profiles/service";

export async function GET() {
  let user;
  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const profile = await getProfileByUserId(user.id);

  return NextResponse.json({
    profile: profile
      ? { ...profile, avatarUrl: profile.avatarKey ? avatarUrl(profile.avatarKey) : null }
      : null,
  });
}

export async function PATCH(req: Request) {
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

  try {
    const profile = await updateProfile({
      userId: user.id,
      ...(displayName != null && { displayName: String(displayName) }),
      ...(username != null && { username: String(username) }),
      ...(bio != null && { bio: String(bio) }),
      ...(universityId != null && { universityId: String(universityId) }),
    });

    return NextResponse.json({ profile }, { status: 200 });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "Profile not found") {
        return NextResponse.json(
          { error: "Profile not found" },
          { status: 404 },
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
      { error: "Failed to update profile" },
      { status: 500 },
    );
  }
}
