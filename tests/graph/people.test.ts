import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { POST as onboardingHandler } from "@/app/api/profiles/onboarding/route";
import { POST as followHandler } from "@/app/api/follows/route";
import { GET as peopleHandler } from "@/app/api/people/university/route";
import { getPeopleAtUniversity } from "@/lib/graph/service";
import { db, truncateTables } from "@/tests/setup";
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

async function listPeople(token: string, cursor?: string, limit?: number) {
  const url = new URL("http://localhost/api/people/university");
  if (cursor != null) url.searchParams.set("cursor", cursor);
  if (limit != null) url.searchParams.set("limit", String(limit));
  const req = new Request(url.toString());
  mockWithCookie(token);
  return peopleHandler(req);
}

function json(res: Response) {
  return res.json();
}

async function insertUniversity(name = "University of Test") {
  let [uni] = await db
    .insert(universities)
    .values({ name, location: "Test City" })
    .onConflictDoNothing()
    .returning({ id: universities.id });
  if (!uni) {
    [uni] = await db
      .select({ id: universities.id })
      .from(universities)
      .where(eq(universities.name, name));
  }
  return uni.id;
}

describe("people at university", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("requires authentication", async () => {
    const res = await listPeople("dummy-token");
    expect(res.status).toBe(401);
  });

  it("returns an empty list when the viewer has no university", async () => {
    const { token, userId } = await signup("a@example.com");
    await onboard(token, "aauser");

    const res = await listPeople(token);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.users).toEqual([]);
    expect(body.nextCursor).toBeNull();
  });

  it("returns people at the same university, excluding self and followed users", async () => {
    const universityId = await insertUniversity();
    const { token: tokenA, userId: userIdA } = await signup("a@example.com");
    const { token: tokenB, userId: userIdB } = await signup("b@example.com");
    const { token: tokenC, userId: userIdC } = await signup("c@example.com");
    await onboard(tokenA, "aauser", universityId);
    await onboard(tokenB, "bbuser", universityId);
    await onboard(tokenC, "ccuser", universityId);

    // A follows B, so B should be excluded; C should appear.
    await follow(tokenA, userIdB);

    const res = await listPeople(tokenA);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.users.map((u: { id: string }) => u.id)).toEqual([userIdC]);
    expect(body.nextCursor).toBeNull();
  });

  it("excludes people at other universities", async () => {
    const universityId = await insertUniversity();
    const otherId = await insertUniversity("Other University");
    const { token: tokenA, userId: userIdA } = await signup("a@example.com");
    const { userId: userIdB } = await signup("b@example.com");
    await onboard(tokenA, "aauser", universityId);
    await onboard("dummy", "bbuser", otherId);

    const res = await listPeople(tokenA);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.users.map((u: { id: string }) => u.id)).not.toContain(userIdB);
    expect(body.users).toEqual([]);
  });

  it("paginates with cursor", async () => {
    const universityId = await insertUniversity();
    const { token: tokenA, userId: userIdA } = await signup("a@example.com");
    await onboard(tokenA, "aauser", universityId);
    const targets: string[] = [];
    for (let i = 0; i < 3; i++) {
      const { userId, token } = await signup(`target${i}@example.com`);
      await onboard(token, `target${i}user`, universityId);
      targets.push(userId);
    }

    const page1 = await listPeople(tokenA, undefined, 2);
    expect(page1.status).toBe(200);
    const body1 = await json(page1);
    expect(body1.users).toHaveLength(2);
    expect(body1.nextCursor).toBeDefined();

    const page2 = await listPeople(tokenA, body1.nextCursor, 2);
    expect(page2.status).toBe(200);
    const body2 = await json(page2);
    expect(body2.users).toHaveLength(1);
    expect(body2.nextCursor).toBeNull();

    const allIds = [
      ...body1.users.map((u: { id: string }) => u.id),
      ...body2.users.map((u: { id: string }) => u.id),
    ].sort();
    expect(allIds).toEqual(targets.sort());
  });
});

async function follow(token: string, followingId: string) {
  const req = new Request("http://localhost/api/follows", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ followingId }),
  });
  mockWithCookie(token);
  return followHandler(req);
}
