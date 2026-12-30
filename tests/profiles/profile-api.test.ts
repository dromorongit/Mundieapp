import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { POST as onboardingHandler } from "@/app/api/profiles/onboarding/route";
import { GET as profileHandler } from "@/app/api/profiles/[username]/route";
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

async function getProfile(token: string, username: string) {
  const req = new Request("http://localhost/api/profiles/" + username, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  mockWithCookie(token);
  return profileHandler(req, {
    params: Promise.resolve({ username }),
  });
}

function json(res: Response) {
  return res.json();
}

describe("GET /api/profiles/[username]", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("returns 200 for an existing profile without email, phone, or userId", async () => {
    const { token } = await signup("profile@example.com");
    await onboard(token, "profuser");

    const res = await getProfile(token, "profuser");
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.profile.username).toBe("profuser");
    expect(body.profile.displayName).toBe("Test User");
    expect(body.profile.userId).toBeUndefined();
    expect(body.profile.email).toBeUndefined();
    expect(body.profile.phone).toBeUndefined();
    expect(body.counts).toBeDefined();
    expect(body.counts.posts).toBe(0);
    expect(body.counts.followers).toBe(0);
    expect(body.counts.following).toBe(0);
  });

  it("returns 404 for a missing profile", async () => {
    const { token } = await signup("noprofile@example.com");

    const res = await getProfile(token, "nonexistent");
    expect(res.status).toBe(404);
  });

  it("requires authentication", async () => {
    const req = new Request("http://localhost/api/profiles/profuser", {
      method: "GET",
    });
    mockNoAuth();
    const res = await profileHandler(req, {
      params: Promise.resolve({ username: "profuser" }),
    });
    expect(res.status).toBe(401);
  });
});
