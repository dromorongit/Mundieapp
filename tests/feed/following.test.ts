import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { POST as onboardingHandler } from "@/app/api/profiles/onboarding/route";
import { POST as followHandler } from "@/app/api/follows/route";
import { GET as followingFeedHandler } from "@/app/api/feed/following/route";
import { db, truncateTables } from "@/tests/setup";
import { posts } from "@/lib/posts/schema";

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

const mockHeaders = vi.mocked(headers);

function mockWithCookie(token: string) {
  mockHeaders.mockResolvedValue(
    new Headers({ cookie: `mundie_session=${token}` }),
  );
}

function mockNoAuth() {
  mockHeaders.mockResolvedValue(new Headers());
}

async function signup(email: string, password = "TestPass123!") {
  const req = new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  mockNoAuth();
  const res = await signupHandler(req);
  expect(res.status).toBe(201);
  const data = await res.json();
  return { token: data.token as string, userId: data.user.id as string };
}

async function onboard(token: string, username: string) {
  const req = new Request("http://localhost/api/profiles/onboarding", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ displayName: "Test User", username }),
  });
  mockWithCookie(token);
  return onboardingHandler(req);
}

async function follow(token: string, followingId: string) {
  const req = new Request("http://localhost/api/follows", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ followingId }),
  });
  mockWithCookie(token);
  return followHandler(req);
}

async function insertPost(authorId: string, content: string, createdAt: Date) {
  await db.insert(posts).values({
    authorId,
    content,
    createdAt,
    updatedAt: createdAt,
  });
}

async function getFollowingFeed(
  token: string,
  cursor?: string | null,
  limit?: number,
) {
  const url = new URL("http://localhost/api/feed/following");
  if (cursor != null) url.searchParams.set("cursor", cursor);
  if (limit != null) url.searchParams.set("limit", String(limit));
  const req = new Request(url.toString());
  mockWithCookie(token);
  return followingFeedHandler(req);
}

function json(res: Response) {
  return res.json();
}

function postIds(body: { posts: Array<{ id: string }> }) {
  return body.posts.map((p) => p.id);
}

function contentsOrder(body: { posts: Array<{ content: string }> }) {
  return body.posts.map((p) => p.content);
}

describe("following feed", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("requires authentication", async () => {
    const res = await getFollowingFeed("dummy-token");
    expect(res.status).toBe(401);
  });

  it("returns the viewer's own posts and followed users' posts, newest first", async () => {
    const { token: tokenA, userId: userIdA } = await signup("a@example.com");
    const { userId: userIdB } = await signup("b@example.com");
    const { userId: userIdC } = await signup("c@example.com");
    await onboard(tokenA, "aauser");
    await onboard("dummy", "bbuser");
    await onboard("dummy", "ccuser");

    await follow(tokenA, userIdB);
    // C is not followed by A.

    const t1 = new Date("2026-01-10T10:00:00.000Z");
    const t2 = new Date("2026-01-10T10:05:00.000Z");
    const t3 = new Date("2026-01-10T10:03:00.000Z");
    await insertPost(userIdB, "from b", t1);   // oldest
    await insertPost(userIdA, "from a", t3);    // middle
    await insertPost(userIdC, "from c", t2);    // not followed, excluded
    await insertPost(userIdA, "newer a", t2);   // second newest

    const res = await getFollowingFeed(tokenA);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.posts).toHaveLength(3);
    expect(contentsOrder(body)).toEqual(["newer a", "from a", "from b"]);
    expect(body.nextCursor).toBeNull();

    const payload = JSON.stringify(body);
    expect(payload).not.toContain("a@example.com");
    expect(payload).not.toContain("b@example.com");
    expect(payload).not.toContain("c@example.com");
  });

  it("excludes posts from users the viewer does not follow", async () => {
    const { token: tokenA, userId: userIdA } = await signup("a@example.com");
    const { userId: userIdB } = await signup("b@example.com");
    await onboard(tokenA, "aauser");
    await onboard("dummy", "bbuser");

    await insertPost(userIdA, "own post", new Date("2026-01-10T10:00:00.000Z"));
    await insertPost(userIdB, "unfollowed post", new Date("2026-01-10T10:01:00.000Z"));

    const res = await getFollowingFeed(tokenA);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.posts).toHaveLength(1);
    expect(body.posts[0].content).toBe("own post");
  });

  it("paginates with cursor without repeats or skips, including close timestamps", async () => {
    const { token: tokenA, userId: userIdA } = await signup("a@example.com");
    const { userId: userIdB } = await signup("b@example.com");
    await onboard(tokenA, "aauser");
    await onboard("dummy", "bbuser");
    await follow(tokenA, userIdB);

    const base = new Date("2026-06-15T12:00:00.000Z");
    // Several posts at the same millisecond, plus one 1 ms newer.
    const inserted: string[] = [];
    for (let i = 0; i < 4; i++) {
      const [result] = await db
        .insert(posts)
        .values({
          authorId: i % 2 === 0 ? userIdA : userIdB,
          content: `post ${i}`,
          createdAt: base,
          updatedAt: base,
        })
        .returning({ id: posts.id });
      inserted.push(result!.id);
    }
    const [newer] = await db
      .insert(posts)
      .values({
        authorId: userIdB,
        content: "newer post",
        createdAt: new Date(base.getTime() + 1),
        updatedAt: new Date(base.getTime() + 1),
      })
      .returning({ id: posts.id });

    const allIds = [...inserted, newer!.id].sort();

    const page1 = await getFollowingFeed(tokenA, null, 2);
    expect(page1.status).toBe(200);
    const body1 = await json(page1);
    expect(body1.posts).toHaveLength(2);
    expect(body1.nextCursor).toBeDefined();
    expect(body1.posts[0].content).toBe("newer post");

    const page2 = await getFollowingFeed(tokenA, body1.nextCursor, 2);
    expect(page2.status).toBe(200);
    const body2 = await json(page2);
    expect(body2.posts).toHaveLength(2);
    expect(body2.nextCursor).toBeDefined();

    const page3 = await getFollowingFeed(tokenA, body2.nextCursor, 2);
    expect(page3.status).toBe(200);
    const body3 = await json(page3);
    expect(body3.posts).toHaveLength(1);
    expect(body3.nextCursor).toBeNull();

    const seen = [
      ...postIds(body1),
      ...postIds(body2),
      ...postIds(body3),
    ];
    expect(seen.sort()).toEqual(allIds);
    expect(new Set(seen).size).toBe(seen.length);

    // Every page must be ordered newest first by (createdAt, id).
    for (const body of [body1, body2, body3]) {
      for (let i = 0; i < body.posts.length - 1; i++) {
        const a = body.posts[i];
        const b = body.posts[i + 1];
        expect(
          new Date(a.createdAt).getTime() > new Date(b.createdAt).getTime() ||
            (new Date(a.createdAt).getTime() ===
              new Date(b.createdAt).getTime() &&
              a.id > b.id),
        ).toBe(true);
      }
    }
  });

  it("defaults to 10 posts per page", async () => {
    const { token: tokenA, userId: userIdA } = await signup("a@example.com");
    await onboard(tokenA, "aauser");
    const base = new Date("2026-01-10T10:00:00.000Z");
    for (let i = 0; i < 12; i++) {
      await insertPost(
        userIdA,
        `post ${i}`,
        new Date(base.getTime() + i * 60000),
      );
    }

    const res = await getFollowingFeed(tokenA);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.posts).toHaveLength(10);
    expect(body.nextCursor).toBeDefined();

    const page2 = await getFollowingFeed(tokenA, body.nextCursor);
    const body2 = await json(page2);
    expect(body2.posts).toHaveLength(2);
    expect(body2.nextCursor).toBeNull();
  });
});
