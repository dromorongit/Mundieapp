import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { createUser, createSession } from "@/lib/auth/service";
import { db, truncateTables } from "@/tests/setup";
import { eq } from "drizzle-orm";
import { users } from "@/lib/auth/schema";
import { middleware } from "@/middleware";

const TEST_PASSWORD = "TestPass123!";

function request(path: string, token?: string) {
  const headers: HeadersInit = {};
  if (token) {
    headers.cookie = `mundie_session=${token}`;
  }
  return new NextRequest(`http://localhost${path}`, { headers });
}

async function createMustChangeUser() {
  const user = await createUser({
    email: "mustchange@example.com",
    password: TEST_PASSWORD,
  });
  await db
    .update(users)
    .set({ mustChangePassword: true })
    .where(eq(users.id, user.id));
  const { token } = await createSession({ userId: user.id });
  return { user, token };
}

async function createNormalUser() {
  const user = await createUser({
    email: "normal@example.com",
    password: TEST_PASSWORD,
  });
  const { token } = await createSession({ userId: user.id });
  return { user, token };
}

describe("auth/middleware must-change-password", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  const ALLOWED = [
    "/api/auth/change-password",
    "/api/auth/logout",
    "/api/auth/me",
  ];

  it("blocks routes other than change-password, logout and me", async () => {
    const { token } = await createMustChangeUser();

    const blocked = await middleware(request("/api/auth/login", token));
    expect(blocked.status).toBe(403);
    const body = (await blocked.json()) as { error: string };
    expect(body.error).toContain("password");

    for (const path of ALLOWED) {
      const res = await middleware(request(path, token));
      expect(res.status).not.toBe(403);
    }
  });

  it("does not block a normal user", async () => {
    const { token } = await createNormalUser();

    const res = await middleware(request("/api/auth/login", token));
    expect(res.status).not.toBe(403);

    const meRes = await middleware(request("/api/auth/me", token));
    expect(meRes.status).not.toBe(403);
  });

  it("lets unauthenticated requests through", async () => {
    const res = await middleware(request("/api/auth/login"));
    expect(res.status).not.toBe(403);

    const meRes = await middleware(request("/api/auth/me"));
    expect(meRes.status).not.toBe(403);
  });

  it("blocks an invalid session", async () => {
    const res = await middleware(
      request("/api/auth/me", "definitely-not-a-valid-token"),
    );
    expect(res.status).not.toBe(403);
  });
});
