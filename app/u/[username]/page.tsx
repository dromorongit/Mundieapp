import Image from "next/image";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getSessionTokenFromRequest, getCurrentUser } from "@/lib/auth/service";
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

        <div className="flex flex-col items-center text-center mb-4">
          <Avatar
            src={avatarSrc}
            initials={initials}
            size={48}
          />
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

        <div className="grid grid-cols-3 gap-4 border-b border-border pb-4 mb-6 text-center">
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

        <div className="space-y-3">
          {currentUserId != null && currentUserId === profile.userId ? (
            <Link
              href="/profile/edit"
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
              style={{ minHeight: 48 }}
            >
              Edit profile
            </Link>
          ) : (
            <FollowButton
              followingId={profile.userId}
              initialFollowing={viewerFollowsProfile}
            />
          )}
        </div>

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
          <p className="mt-8 text-sm text-muted-foreground text-center">
            No posts yet.
          </p>
        )}
      </div>
    </div>
  );
}
