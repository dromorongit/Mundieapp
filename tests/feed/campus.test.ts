import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { POST as onboardingHandler } from "@/app/api/profiles/onboarding/route";
import { GET as campusFeedHandler } from "@/app/api/feed/campus/route";
import { db, truncateTables } from "@/tests/setup";
import { posts } from "@/lib/posts/schema";
import { universities } from "@/lib/universities/schema";
import { eq } from "drizzle-orm";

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

async function onboard(
  token: string,
  username: string,
  universityId: string | null = null,
) {
  const req = new Request("http://localhost/api/profiles/onboarding", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ displayName: "Test User", username, universityId }),
  });
  mockWithCookie(token);
  return onboardingHandler(req);
}

async function insertPost(authorId: string, content: string, createdAt: Date) {
  await db.insert(posts).values({
    authorId,
    content,
    createdAt,
    updatedAt: createdAt,
  });
}

async function insertUniversity(name = "Test University") {
  let [row] = await db
    .insert(universities)
    .values({ name, location: "Test City" })
    .onConflictDoNothing()
    .returning({ id: universities.id });
  if (!row) {
    [row] = await db
      .select({ id: universities.id })
      .from(universities)
      .where(eq(universities.name, name));
  }
  return row!.id;
}

async function getCampusFeed(
  token: string,
  cursor?: string | null,
  limit?: number,
) {
  const url = new URL("http://localhost/api/feed/campus");
  if (cursor != null) url.searchParams.set("cursor", cursor);
  if (limit != null) url.searchParams.set("limit", String(limit));
  const req = new Request(url.toString());
  mockWithCookie(token);
  return campusFeedHandler(req);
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

describe("campus feed", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("requires authentication", async () => {
    const res = await getCampusFeed("dummy-token");
    expect(res.status).toBe(401);
  });

  it("returns an empty list when the viewer has no university", async () => {
    const { token } = await signup("a@example.com");
    await onboard(token, "aauser");

    const res = await getCampusFeed(token);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.posts).toEqual([]);
    expect(body.nextCursor).toBeNull();
  });

  it("returns all posts from the viewer's university, including the viewer's own, newest first", async () => {
    const universityId = await insertUniversity();
    const { token: tokenA, userId: userIdA } = await signup("a@example.com");
    const { token: tokenB, userId: userIdB } = await signup("b@example.com");
    const { token: tokenC, userId: userIdC } = await signup("c@example.com");
    const { userId: userIdE } = await signup("e@example.com");
    await onboard(tokenA, "aauser", universityId);
    await onboard(tokenB, "bbuser", universityId);
    await onboard(tokenC, "ccuser", universityId);

    const otherId = await insertUniversity("Other University");
    await onboard("dummy", "eeuser", otherId);

    await insertPost(userIdB, "from b", new Date("2026-02-01T10:00:00.000Z"));
    await insertPost(userIdA, "from a", new Date("2026-02-01T10:05:00.000Z"));
    await insertPost(userIdC, "from c", new Date("2026-02-01T10:03:00.000Z"));
    await insertPost(
      userIdE,
      "from e (other university)",
      new Date("2026-02-01T10:10:00.000Z"),
    );

    const res = await getCampusFeed(tokenA);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.posts).toHaveLength(3);
    expect(contentsOrder(body)).toEqual(["from a", "from c", "from b"]);

    const payload = JSON.stringify(body);
    expect(payload).not.toContain("a@example.com");
    expect(payload).not.toContain("b@example.com");
    expect(payload).not.toContain("c@example.com");
    expect(payload).not.toContain("e@example.com");
  });

  it("excludes posts from other universities", async () => {
    const universityId = await insertUniversity();
    const otherId = await insertUniversity("Other University");
    const { token: tokenA, userId: userIdA } = await signup("a@example.com");
    const { token: tokenB, userId: userIdB } = await signup("b@example.com");
    const { token: tokenE, userId: userIdE } = await signup("e@example.com");
    await onboard(tokenA, "aauser", universityId);
    await onboard(tokenB, "bbuser", universityId);
    await onboard(tokenE, "eeuser", otherId);

    await insertPost(userIdA, "own post", new Date("2026-02-01T10:00:00.000Z"));
    await insertPost(userIdB, "campus post", new Date("2026-02-01T10:01:00.000Z"));
    await insertPost(
      userIdE,
      "other university post",
      new Date("2026-02-01T10:02:00.000Z"),
    );

    const res = await getCampusFeed(tokenA);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.posts).toHaveLength(2);
    expect(contentsOrder(body)).toEqual(["campus post", "own post"]);

    const payload = JSON.stringify(body);
    expect(payload).not.toContain("e@example.com");
  });

  it("paginates with cursor without repeats or skips", async () => {
    const universityId = await insertUniversity();
    const { token: tokenA } = await signup("a@example.com");
    await onboard(tokenA, "aauser", universityId);
    const targets: string[] = [];
    for (let i = 0; i < 5; i++) {
      const { userId, token } = await signup(`target${i}@example.com`);
      await onboard(token, `target${i}user`, universityId);
      targets.push(userId);
    }

    const base = new Date("2026-06-15T12:00:00.000Z");
    const inserted: string[] = [];
    for (let i = 0; i < 5; i++) {
      const [result] = await db
        .insert(posts)
        .values({
          authorId: targets[i],
          content: `post ${i}`,
          createdAt: new Date(base.getTime() + i * 1000),
          updatedAt: new Date(base.getTime() + i * 1000),
        })
        .returning({ id: posts.id });
      inserted.push(result!.id);
    }
    const [own] = await db
      .insert(posts)
      .values({
        authorId: targets[0],
        content: "own post",
        createdAt: new Date(base.getTime() + 5000),
        updatedAt: new Date(base.getTime() + 5000),
      })
      .returning({ id: posts.id });
    inserted.push(own!.id);

    const page1 = await getCampusFeed(tokenA, null, 2);
    expect(page1.status).toBe(200);
    const body1 = await json(page1);
    expect(body1.posts).toHaveLength(2);
    expect(body1.posts[0].content).toBe("own post");
    expect(body1.nextCursor).toBeDefined();

    const page2 = await getCampusFeed(tokenA, body1.nextCursor, 2);
    expect(page2.status).toBe(200);
    const body2 = await json(page2);
    expect(body2.posts).toHaveLength(2);
    expect(body2.nextCursor).toBeDefined();

    const page3 = await getCampusFeed(tokenA, body2.nextCursor, 2);
    expect(page3.status).toBe(200);
    const body3 = await json(page3);
    expect(body3.posts).toHaveLength(2);
    expect(body3.nextCursor).toBeNull();

    const seen = [...postIds(body1), ...postIds(body2), ...postIds(body3)];
    expect(seen.sort()).toEqual(inserted.sort());
    expect(new Set(seen).size).toBe(6);
  });
});
