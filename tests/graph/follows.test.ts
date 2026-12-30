import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { POST as onboardingHandler } from "@/app/api/profiles/onboarding/route";
import { POST as followHandler } from "@/app/api/follows/route";
import { DELETE as unfollowHandler } from "@/app/api/follows/[followingId]/route";
import { GET as followersHandler } from "@/app/api/follows/followers/[userId]/route";
import { GET as followingHandler } from "@/app/api/follows/following/[userId]/route";
import { getFollowingStatus } from "@/lib/graph/service";
import { truncateTables } from "@/tests/setup";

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

async function unfollow(token: string, followingId: string) {
  const req = new Request("http://localhost/api/follows/x", {
    method: "DELETE",
  });
  mockWithCookie(token);
  return unfollowHandler(req, { params: Promise.resolve({ followingId }) });
}

async function listFollowers(
  token: string,
  userId: string,
  limit?: number,
  cursor?: string,
) {
  const url = new URL(`http://localhost/api/follows/followers/${userId}`);
  if (limit != null) url.searchParams.set("limit", String(limit));
  if (cursor != null) url.searchParams.set("cursor", cursor);
  const req = new Request(url.toString());
  mockWithCookie(token);
  return followersHandler(req, { params: Promise.resolve({ userId }) });
}

async function listFollowing(
  token: string,
  userId: string,
  limit?: number,
  cursor?: string,
) {
  const url = new URL(`http://localhost/api/follows/following/${userId}`);
  if (limit != null) url.searchParams.set("limit", String(limit));
  if (cursor != null) url.searchParams.set("cursor", cursor);
  const req = new Request(url.toString());
  mockWithCookie(token);
  return followingHandler(req, { params: Promise.resolve({ userId }) });
}

function json(res: Response) {
  return res.json();
}

describe("follows", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("requires authentication to follow", async () => {
    const res = await follow("dummy-token", "00000000-0000-0000-0000-000000000001");
    expect(res.status).toBe(401);
  });

  it("follows a user and repeating the follow is safe (idempotent)", async () => {
    const { token: tokenA } = await signup("a@example.com");
    const { token: tokenB, userId: userIdB } = await signup("b@example.com");
    await onboard(tokenB, "bbuser");

    const res1 = await follow(tokenA, userIdB);
    expect(res1.status).toBe(201);
    expect((await json(res1)).follow.created).toBe(true);

    const res2 = await follow(tokenA, userIdB);
    expect(res2.status).toBe(201);
    expect((await json(res2)).follow.created).toBe(false);
  });

  it("rejects following yourself", async () => {
    const { token, userId } = await signup("a@example.com");
    const res = await follow(token, userId);
    expect(res.status).toBe(400);
  });

  it("rejects following a nonexistent user", async () => {
    const { token } = await signup("a@example.com");
    const res = await follow(token, "00000000-0000-0000-0000-000000000000");
    expect(res.status).toBe(404);
  });

  it("requires authentication to unfollow", async () => {
    const res = await unfollow("dummy-token", "00000000-0000-0000-0000-000000000001");
    expect(res.status).toBe(401);
  });

  it("unfollows after following, and repeating unfollow is safe (idempotent)", async () => {
    const { token: tokenA } = await signup("a@example.com");
    const { token: tokenB, userId: userIdB } = await signup("b@example.com");
    await onboard(tokenA, "aauser");
    await onboard(tokenB, "bbuser");

    await follow(tokenA, userIdB);

    const res1 = await unfollow(tokenA, userIdB);
    expect(res1.status).toBe(200);
    expect((await json(res1)).ok).toBe(true);

    const res2 = await unfollow(tokenA, userIdB);
    expect(res2.status).toBe(200);
    expect((await json(res2)).ok).toBe(true);
  });

  it("unfollowing a user you never followed is safe", async () => {
    const { token: tokenA } = await signup("a@example.com");
    const { userId: userIdB } = await signup("b@example.com");

    const res = await unfollow(tokenA, userIdB);
    expect(res.status).toBe(200);
  });

  it("returns followers of a user without email or phone", async () => {
    const { token: tokenA, userId: userIdA } = await signup("a@example.com", "Pass1234!");
    const { token: tokenB, userId: userIdB } = await signup("b@example.com", "Pass1234!");
    await onboard(tokenA, "aauser");
    await onboard(tokenB, "bbuser");

    await follow(tokenA, userIdB);

    const res = await listFollowers(tokenB, userIdB);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.users).toHaveLength(1);
    expect(body.users[0].id).toBe(userIdA);
    expect(body.users[0].username).toBe("aauser");
    expect(body.users[0].displayName).toBe("Test User");
    expect(body.users[0].email).toBeUndefined();
    expect(body.users[0].phone).toBeUndefined();
    expect(body.nextCursor).toBeNull();

    const payload = JSON.stringify(body);
    expect(payload).not.toContain("a@example.com");
    expect(payload).not.toContain("b@example.com");
  });

  it("returns following of a user without email or phone", async () => {
    const { token: tokenA, userId: userIdA } = await signup("a@example.com", "Pass1234!");
    const { token: tokenB, userId: userIdB } = await signup("b@example.com", "Pass1234!");
    await onboard(tokenA, "aauser");
    await onboard(tokenB, "bbuser");

    await follow(tokenA, userIdB);

    const res = await listFollowing(tokenA, userIdA);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.users).toHaveLength(1);
    expect(body.users[0].id).toBe(userIdB);
    expect(body.users[0].username).toBe("bbuser");
    expect(body.users[0].email).toBeUndefined();
    expect(body.users[0].phone).toBeUndefined();

    const payload = JSON.stringify(body);
    expect(payload).not.toContain("a@example.com");
    expect(payload).not.toContain("b@example.com");
  });

  it("paginates following list with cursor", async () => {
    const { token: tokenA, userId: userIdA } = await signup("a@example.com", "Pass1234!");
    await onboard(tokenA, "aauser");
    const targets = [];
    for (let i = 0; i < 3; i++) {
      const { userId, token } = await signup(`target${i}@example.com`, "Pass1234!");
      await onboard(token, `target${i}user`);
      targets.push(userId);
    }

    for (const targetId of targets) {
      await follow(tokenA, targetId);
    }

    const page1 = await listFollowing(tokenA, userIdA, 2);
    expect(page1.status).toBe(200);
    const body1 = await json(page1);
    expect(body1.users).toHaveLength(2);
    expect(body1.nextCursor).toBeDefined();

    const page2 = await listFollowing(tokenA, userIdA, 2, body1.nextCursor);
    expect(page2.status).toBe(200);
    const body2 = await json(page2);
    expect(body2.users).toHaveLength(1);
    expect(body2.nextCursor).toBeNull();
  });

  it("rate limits follows", async () => {
    const { token: tokenA } = await signup("a@example.com", "Pass1234!");
    const { userId: userIdB } = await signup("b@example.com", "Pass1234!");
    await onboard("dummy", "bbuser");

    for (let i = 0; i < 60; i++) {
      const res = await follow(tokenA, userIdB);
      expect(res.status).toBe(201);
    }

    const res = await follow(tokenA, userIdB);
    expect(res.status).toBe(429);
    const body = await json(res);
    expect(body.error).toBeDefined();
  });

  it("requires authentication to view followers", async () => {
    const res = await listFollowers("dummy-token", "00000000-0000-0000-0000-000000000001");
    expect(res.status).toBe(401);
  });

  it("requires authentication to view following", async () => {
    const res = await listFollowing("dummy-token", "00000000-0000-0000-0000-000000000001");
    expect(res.status).toBe(401);
  });

  it("returns empty lists when there are no follows", async () => {
    const { token, userId } = await signup("a@example.com", "Pass1234!");
    await onboard(token, "aauser");

    const followers = await listFollowers(token, userId);
    expect((await json(followers)).users).toEqual([]);

    const following = await listFollowing(token, userId);
    expect((await json(following)).users).toEqual([]);
  });
});

describe("getFollowingStatus", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("returns an empty set when the user follows no one", async () => {
    const { token, userId } = await signup("a@example.com");
    await onboard(token, "aauser");

    const result = await getFollowingStatus({
      followerId: userId,
      followingIds: ["00000000-0000-0000-0000-000000000002"],
    });
    expect(result).toEqual(new Set());
  });

  it("returns only the ids the user follows", async () => {
    const { token: tokenA, userId: userIdA } = await signup("a@example.com");
    const { userId: userIdB } = await signup("b@example.com");
    const { userId: userIdC } = await signup("c@example.com");
    await onboard(tokenA, "aauser");
    await onboard("dummy", "bbuser");
    await onboard("dummy", "ccuser");

    await follow(tokenA, userIdB);

    const result = await getFollowingStatus({
      followerId: userIdA,
      followingIds: [userIdB, userIdC],
    });
    expect(result.has(userIdB)).toBe(true);
    expect(result.has(userIdC)).toBe(false);
  });

  it("returns an empty set when given no ids", async () => {
    const { token, userId } = await signup("a@example.com");
    await onboard(token, "aauser");

    const result = await getFollowingStatus({
      followerId: userId,
      followingIds: [],
    });
    expect(result).toEqual(new Set());
  });
});
