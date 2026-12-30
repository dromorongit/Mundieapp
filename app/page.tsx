import Image from "next/image";
import Link from "next/link";
import { getCurrentUser, getSessionTokenFromRequest } from "@/lib/auth/service";
import { getProfileByUserId } from "@/lib/profiles/service";
import { getPeopleAtUniversity, getFollowingStatus } from "@/lib/graph/service";
import LogoutButton from "@/components/logout-button";
import Avatar from "@/components/avatar";
import { avatarUrl } from "@/lib/media/r2";
import FollowButton from "@/components/follow-button";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const token = await getSessionTokenFromRequest();
  const user = token ? await getCurrentUser(token) : null;
  const { cursor } = await searchParams;

  const initials = (name: string) => name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("") || "M";

  if (!user) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-16 text-center">
          <Image
            src="/brand/mundieapplogo-trimmed.png"
            alt="Mundie"
            width={160}
            height={160}
            priority
            className="h-auto w-auto max-w-[40%]"
          />

          <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">
            Your world welcomed
          </h1>
          <p className="mt-2 text-sm text-muted-foreground sm:text-base">
            Ghanaian universities first.
          </p>

          <div className="mt-10 w-full space-y-3">
            <Link
              href="/auth/signup"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
              style={{ minHeight: 48 }}
            >
              Sign up
            </Link>
            <Link
              href="/auth/login"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
              style={{ minHeight: 48 }}
            >
              Log in
            </Link>
          </div>
        </main>
      </div>
    );
  }

  let universityId: string | null = null;
  let people: { id: string; username: string; displayName: string; avatarKey: string | null; isFollowing: boolean }[] = [];
  let nextCursor: string | null = null;
  let peopleError = false;

  try {
    const profile = await getProfileByUserId(user.id);
    universityId = profile?.universityId ?? null;
  } catch {
    universityId = null;
  }

  if (universityId) {
    try {
      const result = await getPeopleAtUniversity({ userId: user.id, cursor, limit: 10 });
      const followedIds =
        (await getFollowingStatus({
          followerId: user.id,
          followingIds: result.users.map((u) => u.id),
        }).catch(() => new Set())) ?? new Set();

      people = result.users.map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        avatarKey: u.avatarKey,
        isFollowing: followedIds.has(u.id),
      }));
      nextCursor = result.nextCursor;
    } catch {
      peopleError = true;
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-16 text-center">
        <Image
          src="/brand/mundieapplogo-trimmed.png"
          alt="Mundie"
          width={160}
          height={160}
          priority
          className="h-auto w-auto max-w-[40%]"
        />

        <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">
          Your world welcomed
        </h1>
        <p className="mt-2 text-sm text-muted-foreground sm:text-base">
          Ghanaian universities first.
        </p>

        <div className="mt-10 w-full space-y-4">
          <div className="rounded-lg border border-border bg-card p-6 text-card-foreground shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Account
            </p>
            <p className="mt-2 text-sm font-semibold break-all">
              {user.email ?? user.phone}
            </p>
          </div>

          {universityId ? (
            <>
              <div className="rounded-lg border border-border bg-card p-4 shadow-sm w-full">
                <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-3">
                  People at your university
                </h2>
                {peopleError && (
                  <p className="mb-3 text-sm text-destructive text-center">
                    Could not load people. Try again later.
                  </p>
                )}
                {people.length === 0 && !peopleError && (
                  <p className="text-sm text-muted-foreground text-center">
                    No one else at your university yet.
                  </p>
                )}
                {people.length > 0 && (
                  <div className="space-y-2">
                    {people.map((person) => {
                      const avatarSrc = person.avatarKey
                        ? avatarUrl(person.avatarKey)
                        : null;
                      return (
                        <div
                          key={person.id}
                          className="flex items-center gap-3 rounded-lg border border-border bg-background p-2"
                        >
                          <Avatar
                            src={avatarSrc}
                            initials={initials(person.displayName)}
                            size={32}
                            ariaLabel={`${person.displayName} avatar`}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold leading-none truncate">
                              {person.displayName}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground truncate">
                              @{person.username}
                            </p>
                          </div>
                          <FollowButton
                            followingId={person.id}
                            initialFollowing={person.isFollowing}
                            className="shrink-0"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
                {nextCursor && (
                  <Link
                    href={`?cursor=${encodeURIComponent(nextCursor)}`}
                    className="w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
                    style={{ minHeight: 44 }}
                  >
                    See more
                  </Link>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-border bg-card p-4 shadow-sm w-full">
              <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-3">
                People at your university
              </h2>
              <p className="text-sm text-muted-foreground mb-3">
                Add your university to see people at your university.
              </p>
              <Link
                href="/profile/edit"
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
                style={{ minHeight: 44 }}
              >
                Add university
              </Link>
            </div>
          )}

          <Link
            href="/compose"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors"
            style={{ minHeight: 48 }}
          >
            New post
          </Link>
          <LogoutButton />
        </div>
      </main>
    </div>
  );
}
