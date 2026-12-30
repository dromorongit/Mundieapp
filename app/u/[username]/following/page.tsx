import Image from "next/image";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getSessionTokenFromRequest, getCurrentUser } from "@/lib/auth/service";
import { getProfileByUsername } from "@/lib/profiles/service";
import { getDb } from "@/lib/db";
import { universities } from "@/lib/universities/schema";
import { eq } from "drizzle-orm";
import Avatar from "@/components/avatar";
import { avatarUrl } from "@/lib/media/r2";
import { getFollowing, getFollowingStatus } from "@/lib/graph/service";
import FollowListItem from "@/components/follow-list-item";

export default async function FollowingPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ cursor?: string }>;
}) {
  const { username } = await params;
  const { cursor } = await searchParams;

  const token = await getSessionTokenFromRequest();
  if (!token) {
    redirect("/auth/login");
  }

  const viewer = await getCurrentUser(token);
  const currentUserId = viewer?.id ?? null;

  const data = await getProfileByUsername(username);
  if (!data) {
    notFound();
  }

  const { profile, counts } = data;

  const avatarSrc = profile.avatarKey ? avatarUrl(profile.avatarKey) : null;

  let universityName: string | null = null;
  if (profile.universityId) {
    const db = getDb({ universities });
    if (db) {
      const university = await db.query.universities.findFirst({
        where: eq(universities.id, profile.universityId),
        columns: { name: true },
      });
      universityName = university?.name ?? null;
    }
  }

  const initials = profile.displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("") || "M";

  const { users, nextCursor } = await getFollowing({
    userId: profile.userId,
    cursor,
    limit: 20,
  });

  let followingIds = new Set<string>();
  if (currentUserId != null && users.length > 0) {
    followingIds =
      (await getFollowingStatus({
        followerId: currentUserId,
        followingIds: users.map((user) => user.id),
      }).catch(() => new Set())) ?? new Set();
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-sm px-4 py-6">
        <Link href="/" className="mb-6 inline-block">
          <Image
            src="/brand/mundieapplogo-trimmed.png"
            alt="Mundie"
            width={64}
            height={64}
            className="h-auto w-auto"
          />
        </Link>

        <div className="flex flex-col items-center text-center mb-6">
          <Avatar src={avatarSrc} initials={initials} size={48} />
          <h1 className="text-xl font-semibold tracking-tight">
            {profile.displayName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            @{profile.username}
          </p>
          {profile.bio && (
            <p className="mt-2 text-sm break-words">{profile.bio}</p>
          )}
          {universityName && (
            <p className="mt-1 text-xs text-muted-foreground">
              {universityName}
            </p>
          )}
        </div>

        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Following
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {counts.following} following
        </p>

        {users.length === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground text-center">
            Not following anyone yet.
          </p>
        ) : (
          <>
            <div className="mt-4 space-y-2">
              {users.map((user) => (
                <FollowListItem
                  key={user.id}
                  user={user}
                  isFollowing={followingIds.has(user.id)}
                />
              ))}
            </div>
            {nextCursor && (
              <Link
                href={`/u/${username}/following?cursor=${encodeURIComponent(
                  nextCursor,
                )}`}
                className="w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
                style={{ minHeight: 48 }}
              >
                Load more
              </Link>
            )}
          </>
        )}
      </div>
    </div>
  );
}
