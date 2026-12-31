import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { LuBuilding } from "react-icons/lu";
import { getSessionTokenFromRequest, getCurrentUser } from "@/lib/auth/service";
import LoggedInLayout from "@/components/logged-in-layout";
import LogoutButton from "@/components/logout-button";
import { getProfileByUsername } from "@/lib/profiles/service";
import { getDb } from "@/lib/db";
import { universities } from "@/lib/universities/schema";
import { eq } from "drizzle-orm";
import Avatar from "@/components/avatar";
import { listPostsByUser, type Post } from "@/lib/posts/service";
import { avatarUrl } from "@/lib/media/r2";
import { isFollowing } from "@/lib/graph/service";
import PostCard from "@/components/post-card";
import FollowButton from "@/components/follow-button";

export default async function ProfilePage({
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

  const viewerFollowsProfile =
    currentUserId != null && currentUserId !== profile.userId
      ? await isFollowing(currentUserId, profile.userId).catch(() => false)
      : false;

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

  let posts: Post[] = [];
  let nextCursor: string | null = null;
  let postsError = false;
  try {
    const result = await listPostsByUser({
      userId: profile.userId,
      cursor,
      limit: 10,
    });
    posts = result.posts;
    nextCursor = result.nextCursor;
  } catch {
    postsError = true;
  }

  const isOwn = currentUserId != null && currentUserId === profile.userId;

  return (
    <LoggedInLayout showBack>
      <div className="mx-auto max-w-sm px-4 py-6">
        <div className="mb-6">
          <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:text-left gap-4">
            <Link href={`/u/${profile.username}`} className="flex-shrink-0">
              <Avatar
                src={avatarSrc}
                initials={initials}
                size={48}
                ariaLabel={`${profile.displayName} avatar`}
              />
            </Link>
            <div className="flex-1 min-w-0">
              <div className="grid grid-cols-3 gap-3 text-center border-b border-border pb-4 mb-4">
                <div>
                  <p className="text-sm font-semibold">{counts.posts}</p>
                  <p className="text-xs text-muted-foreground">Posts</p>
                </div>
                <Link
                  href={`/u/${profile.username}/followers`}
                  className="flex flex-col gap-1"
                >
                  <p className="text-sm font-semibold">{counts.followers}</p>
                  <p className="text-xs text-muted-foreground">Followers</p>
                </Link>
                <Link
                  href={`/u/${profile.username}/following`}
                  className="flex flex-col gap-1"
                >
                  <p className="text-sm font-semibold">{counts.following}</p>
                  <p className="text-xs text-muted-foreground">Following</p>
                </Link>
              </div>
              <h1 className="text-xl font-semibold tracking-tight">
                {profile.displayName}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                @{profile.username}
              </p>
              {profile.bio && (
                <p className="mt-3 text-sm break-words">{profile.bio}</p>
              )}
              {universityName && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <LuBuilding size="14" stroke="1.5" />
                  {universityName}
                </p>
              )}
            </div>
          </div>
        </div>

        {isOwn ? (
          <div className="grid grid-cols-2 gap-3 mb-6">
            <Link
              href="/profile/edit"
              className="flex items-center justify-center gap-2 rounded-lg border border-input bg-background px-4 py-3 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
              style={{ minHeight: 44 }}
            >
              Edit profile
            </Link>
            <LogoutButton
              className="border-0 bg-transparent text-muted-foreground hover:bg-accent"
            />
          </div>
        ) : (
          <FollowButton
            followingId={profile.userId}
            initialFollowing={viewerFollowsProfile}
          />
        )}

        {postsError && (
          <p className="mt-6 text-sm text-destructive text-center">
            Could not load posts. Try again later.
          </p>
        )}

        {posts.length > 0 && (
          <section className="mt-8 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Posts
            </h2>
            <div className="space-y-4">
              {posts.map((post, index) => (
                <PostCard
                  key={post.id}
                  post={post}
                  priority={index === 0}
                  currentUserId={currentUserId}
                  author={{
                    displayName: profile.displayName,
                    username: profile.username,
                    avatarUrl: avatarSrc,
                  }}
                />
              ))}
            </div>
            {nextCursor && (
              <Link
                href={`?cursor=${encodeURIComponent(nextCursor)}`}
                className="w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
                style={{ minHeight: 48 }}
              >
                Load more
              </Link>
            )}
          </section>
        )}

        {posts.length === 0 && !postsError && (
          <div className="mt-8 p-6 text-center rounded-xl border border-border bg-accent/50">
            <p className="text-sm text-muted-foreground">
              {isOwn
                ? "No posts yet. Be the first to share."
                : "No posts yet."}
            </p>
            {isOwn && (
              <Link
                href="/compose"
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
                style={{ minHeight: 36 }}
              >
                Create post
              </Link>
            )}
          </div>
        )}
      </div>
    </LoggedInLayout>
  );
}
