"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import PostCard from "@/components/post-card";
import PostSkeleton from "@/components/feed/post-skeleton";
import LogoutButton from "@/components/logout-button";
import FollowButton from "@/components/follow-button";
import Avatar from "@/components/avatar";
import { avatarUrl } from "@/lib/media/r2";

type Tab = "all" | "following" | "campus";

interface FeedPost {
  id: string;
  authorId: string;
  content: string | null;
  media: {
    key: string;
    url: string | null;
    kind: string;
    width: number | null;
    height: number | null;
  } | null;
  createdAt: Date;
  updatedAt: Date;
  author: {
    displayName: string;
    username: string;
    avatarUrl: string | null;
  } | null;
}

interface UniPerson {
  id: string;
  username: string;
  displayName: string;
  avatarKey: string | null;
}

const FEED_LIMIT = 10;
const PEOPLE_LIMIT = 10;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("") || "M";
}

async function apiJSON(path: string): Promise<unknown> {
  const res = await fetch(path, { credentials: "include" });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

function feedUrl(tab: Tab, cursor?: string | null): string {
  const url = new URL(`/api/feed/${tab}`, window.location.origin);
  url.searchParams.set("limit", String(FEED_LIMIT));
  if (cursor) url.searchParams.set("cursor", cursor);
  return url.toString();
}

export default function Home() {
  const router = useRouter();

  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window === "undefined") return "following";
    const params = new URLSearchParams(window.location.search);
    return (params.get("tab") as Tab) ?? "all";
  });

  const [user, setUser] = useState<{ id: string } | null>(null);
  const [authDone, setAuthDone] = useState(false);
  const [universityId, setUniversityId] = useState<string | null>(null);

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [people, setPeople] = useState<UniPerson[]>([]);
  const [peopleNextCursor, setPeopleNextCursor] = useState<string | null>(null);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleError, setPeopleError] = useState(false);
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());

  const loadingRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Keep the tab in sync with the URL so the back button restores it.
  useEffect(() => {
    const onPopstate = () => {
      const params = new URLSearchParams(window.location.search);
      const next = (params.get("tab") as Tab) ?? "all";
      if (next !== tab) setTab(next);
    };
    window.addEventListener("popstate", onPopstate);
    return () => window.removeEventListener("popstate", onPopstate);
  }, [tab]);

  // Load the viewer session.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await apiJSON("/api/auth/me");
        if (!cancelled && me && typeof me === "object" && "user" in me) {
          setUser((me as { user: { id: string } }).user);
          const profileRes = await apiJSON("/api/profiles/me");
          if (
            !cancelled &&
            profileRes &&
            typeof profileRes === "object" &&
            "profile" in profileRes &&
            (profileRes as { profile: { universityId: string | null } | null }).profile
          ) {
            setUniversityId(
              (profileRes as { profile: { universityId: string | null } | null })
                .profile!.universityId,
            );
          }
        } else if (!cancelled) {
          setUser(null);
        }
      } catch {
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setAuthDone(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadFeed = useCallback(
    async (cursor?: string | null) => {
      if (!user) return;
      loadingRef.current = true;
      setLoading(true);
      if (!cursor) setError(null);
      try {
        const data = (await apiJSON(feedUrl(tab, cursor))) as {
          posts: Array<
            Omit<FeedPost, "createdAt" | "updatedAt"> & {
              createdAt: string;
              updatedAt: string;
            }
          >;
          nextCursor: string | null;
        };
        const parsed = data.posts.map((p) => ({
          ...p,
          createdAt: new Date(p.createdAt),
          updatedAt: new Date(p.updatedAt),
        }));
        if (cursor) {
          setPosts((prev) => [...prev, ...parsed]);
        } else {
          setPosts(parsed);
        }
        setNextCursor(data.nextCursor ?? null);
      } catch (err) {
        if (!cursor) {
          setError(
            err instanceof Error ? err.message : "Failed to load feed.",
          );
        }
      } finally {
        loadingRef.current = false;
        setLoading(false);
        setMoreLoading(false);
      }
    },
    [tab, user],
  );

  useEffect(() => {
    if (!user) return;
    (async () => {
      await loadFeed();
    })();
  }, [tab, user, loadFeed]);

  const loadMore = useCallback(async () => {
    if (loadingRef.current || !nextCursor) return;
    setMoreLoading(true);
    try {
      await loadFeed(nextCursor);
    } catch {
      setMoreLoading(false);
    }
  }, [nextCursor, loadFeed]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          !loadingRef.current &&
          nextCursor &&
          !moreLoading
        ) {
          loadMore();
        }
      },
      { rootMargin: "200px" },
    );
    const el = sentinelRef.current;
    if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [nextCursor, loadMore, moreLoading]);

  function handleTabChange(next: Tab) {
    if (next === tab) return;
    setTab(next);
    router.replace(`?tab=${next}`, { scroll: false });
  }

  // People at your university (shown when the Following feed is empty).
  const loadPeople = useCallback(async (cursor?: string | null) => {
    setPeopleLoading(true);
    setPeopleError(false);
    try {
      const url = new URL("/api/people/university", window.location.origin);
      url.searchParams.set("limit", String(PEOPLE_LIMIT));
      if (cursor) url.searchParams.set("cursor", cursor);
      const data = (await apiJSON(url.toString())) as {
        users: UniPerson[];
        nextCursor: string | null;
      };
      if (cursor) {
        setPeople((prev) => [...prev, ...data.users]);
      } else {
        setPeople(data.users);
      }
      setPeopleNextCursor(data.nextCursor ?? null);
    } catch {
      setPeopleError(true);
    } finally {
      setPeopleLoading(false);
    }
  }, []);

  const loadFollowed = useCallback(async () => {
      try {
        const data = (await apiJSON(
          `/api/follows/following/${user!.id}?limit=100`,
        )) as { users: { id: string }[] };
        setFollowedIds(new Set(data.users.map((u) => u.id)));
      } catch {
        setFollowedIds(new Set());
      }
  }, [user]);

  useEffect(() => {
    if (tab !== "following") return;
    (async () => {
      await loadFollowed();
      await loadPeople();
    })();
  }, [tab, loadFollowed, loadPeople]);

  const loadPeopleMore = useCallback(async () => {
    if (peopleLoading || !peopleNextCursor) return;
    await loadPeople(peopleNextCursor);
  }, [peopleLoading, peopleNextCursor, loadPeople]);

  const isAuthenticated = authDone && user != null;

  // Unauthenticated landing.
  if (!isAuthenticated) {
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

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Feed area. */}
      <main className="flex-1 overflow-y-auto pb-24">
        {loading && posts.length === 0 && !error ? (
          <div className="p-4 space-y-4">
            <PostSkeleton count={3} />
          </div>
        ) : null}

        {error && posts.length === 0 && !loading ? (
          <div className="p-6 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setPosts([]);
                setNextCursor(null);
                void loadFeed();
              }}
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
              style={{ minHeight: 36 }}
            >
              Try again
            </button>
          </div>
        ) : null}

        {!error && posts.length > 0 ? (
          <>
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                author={post.author}
                currentUserId={user?.id ?? null}
              />
            ))}
            <div ref={sentinelRef} />
            {nextCursor && !moreLoading && (
              <div className="p-4">
                <button
                  type="button"
                  onClick={loadMore}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
                  style={{ minHeight: 44 }}
                >
                  Load more
                </button>
              </div>
            )}
          </>
        ) : null}

        {/* Empty states. */}
        {!error && !loading && posts.length === 0 && tab === "following" ? (
          <>
            {universityId ? (
              <>
                <div className="p-4 border-b border-border">
                  <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-3">
                    People at your university
                  </h2>
                  {peopleError && (
                    <p className="mb-3 text-sm text-destructive text-center">
                      Could not load people. Try again later.
                    </p>
                  )}
                  {peopleLoading && posts.length === 0 ? (
                    <PostSkeleton count={3} />
                  ) : people.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center">
                      No one else at your university yet.
                    </p>
                  ) : (
                    <>
                      <div className="space-y-2">
                        {people.map((person) => {
                          return (
                            <div
                              key={person.id}
                              className="flex items-center gap-3 rounded-lg border border-border bg-background p-2"
                            >
                              <Avatar
                                src={
                                  person.avatarKey
                                    ? avatarUrl(person.avatarKey)
                                    : null
                                }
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
                                initialFollowing={followedIds.has(person.id)}
                                className="shrink-0"
                              />
                            </div>
                          );
                        })}
                      </div>
                      {peopleNextCursor && !peopleLoading && (
                        <button
                          type="button"
                          onClick={loadPeopleMore}
                          className="mt-3 w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
                          style={{ minHeight: 36 }}
                        >
                          See more
                        </button>
                      )}
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="p-4 border-b border-border">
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
          </>
        ) : null}

        {!error && !loading && posts.length === 0 && tab === "campus" ? (
          <div className="p-6 text-center">
            {universityId ? (
              <>
                <p className="text-sm text-muted-foreground">
                  No posts from your university yet. Be the first to share.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground mb-3">
                  You have not added a university, so there is no campus feed yet.
                </p>
                <Link
                  href="/profile/edit"
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
                  style={{ minHeight: 44 }}
                >
                  Add university
                </Link>
              </>
            )}
          </div>
        ) : null}

        {!error && !loading && posts.length === 0 && tab === "all" ? (
          <div className="p-6 text-center">
            <p className="text-sm text-muted-foreground">
              No posts yet. Be the first to share.
            </p>
          </div>
        ) : null}
      </main>

      {/* Bottom bar: tabs + compose, easy to reach on phones. */}
      <div className="fixed bottom-0 left-0 right-0 border-t border-border bg-background/95 backdrop-blur p-3 z-20">
        <div className="flex items-center justify-between">
          <div className="inline-flex rounded-lg border border-border p-1">
            {[
              { id: "all" as Tab, label: "All" },
              { id: "following" as Tab, label: "Following" },
              { id: "campus" as Tab, label: "Campus" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTabChange(t.id)}
                aria-pressed={tab === t.id}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === t.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent"
                }`}
                style={{ minHeight: 32 }}
              >
                {t.label}
              </button>
            ))}
          </div>
          <Link
            href="/compose"
            className="flex items-center justify-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors"
            style={{ minHeight: 36 }}
          >
            New post
          </Link>
        </div>
        <LogoutButton />
      </div>
    </div>
  );
}
