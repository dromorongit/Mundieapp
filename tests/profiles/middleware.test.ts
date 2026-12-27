import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { createUser, createSession } from "@/lib/auth/service";
import { pool, truncateTables } from "@/tests/setup";
import { middleware } from "@/middleware";

const TEST_PASSWORD = "TestPass123!";

function request(path: string, token?: string) {
  const headers: HeadersInit = {};
  if (token) {
    headers.cookie = `mundie_session=${token}`;
  }
  return new NextRequest(`http://localhost${path}`, { headers });
}

async function createUserWithProfile() {
  const user = await createUser({
    email: "withprofile@example.com",
    password: TEST_PASSWORD,
  });
  const { token } = await createSession({ userId: user.id });
  await pool.query(
    "INSERT INTO profiles (id, user_id, display_name, username, bio, avatar_key, created_at, updated_at) VALUES (gen_random_uuid(), $1, $2, $3, NULL, NULL, NOW(), NOW())",
    [user.id, "Ama Mensah", "amamensah"],
  );
  return { user, token };
}

async function createUserWithoutProfile() {
  const user = await createUser({
    email: "noprofile@example.com",
    password: TEST_PASSWORD,
  });
  const { token } = await createSession({ userId: user.id });
  return { user, token };
}

describe("profiles middleware", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("redirects unauthenticated users on /u/[username] to login", async () => {
    const res = await middleware(request("/u/amamensah"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/auth/login");
  });

  it("redirects unauthenticated users on /profile/edit to login", async () => {
    const res = await middleware(request("/profile/edit"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/auth/login");
  });

  it("redirects unauthenticated users on /onboarding to login", async () => {
    const res = await middleware(request("/onboarding"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/auth/login");
  });

  it("redirects invalid sessions on protected pages to login", async () => {
    const res = await middleware(request("/u/amamensah", "bad-token"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/auth/login");
  });

  it("redirects a logged-in user without a profile to onboarding", async () => {
    const { token } = await createUserWithoutProfile();

    const homeRes = await middleware(request("/", token));
    expect(homeRes.status).toBe(307);
    expect(homeRes.headers.get("location")).toBe("http://localhost/onboarding");

    const profileRes = await middleware(request("/u/bob", token));
    expect(profileRes.status).toBe(307);
    expect(profileRes.headers.get("location")).toBe("http://localhost/onboarding");
  });

  it("does not redirect on /onboarding when the user has no profile", async () => {
    const { token } = await createUserWithoutProfile();
    const res = await middleware(request("/onboarding", token));
    expect(res.status).not.toBe(307);
  });

  it("lets a logged-in user with a profile access pages", async () => {
    const { token } = await createUserWithProfile();

    const homeRes = await middleware(request("/", token));
    expect(homeRes.status).not.toBe(307);

    const profileRes = await middleware(request("/u/bob", token));
    expect(profileRes.status).not.toBe(307);

    const editRes = await middleware(request("/profile/edit", token));
    expect(editRes.status).not.toBe(307);
  });
});
