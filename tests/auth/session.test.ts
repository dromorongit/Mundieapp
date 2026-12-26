import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import crypto from "crypto";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { hashToken } from "@/lib/auth/service";
import { db } from "@/tests/setup";
import { sessions } from "@/lib/auth/schema";
import { GET as meHandler } from "@/app/api/auth/me/route";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { truncateTables } from "@/tests/setup";
import { TEST_USER } from "@/tests/helpers";

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

const mockHeaders = vi.mocked(headers);

function mockBearer(token: string) {
  mockHeaders.mockResolvedValue(
    new Headers({ authorization: `Bearer ${token}` }),
  );
}

async function callSignup(body: Record<string, unknown>) {
  const req = new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  mockHeaders.mockResolvedValue(new Headers());
  return signupHandler(req);
}

async function callMe(token: string) {
  mockBearer(token);
  return meHandler();
}

describe("auth/session-tokens", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("hashes session tokens with SHA-256, not argon2", () => {
    const token = "somesecrettoken";
    expect(hashToken(token)).toBe(
      crypto.createHash("sha256").update(token).digest("hex"),
    );
    expect(hashToken(token)).toBe(hashToken(token));
  });

  it("accepts a valid session token", async () => {
    const res = await callSignup({
      email: TEST_USER.email,
      password: TEST_USER.password,
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { user: { id: string }; token: string };

    const meRes = await callMe(body.token);
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as { user: { id: string } };
    expect(meBody.user.id).toBe(body.user.id);
  });

  it("rejects a wrong session token", async () => {
    await callSignup({
      email: TEST_USER.email,
      password: TEST_USER.password,
    });

    const res = await callMe("wrong-wrong-wrong");
    expect(res.status).toBe(401);
  });

  it("rejects a session ID used as a token", async () => {
    const res = await callSignup({
      email: TEST_USER.email,
      password: TEST_USER.password,
    });
    const body = (await res.json()) as { user: { id: string }; token: string };

    const session = await db.query.sessions.findFirst({
      where: eq(sessions.userId, body.user.id),
    });
    expect(session).toBeDefined();

    const meRes = await callMe(session!.id);
    expect(meRes.status).toBe(401);
  });

  it("rejects a request without a token", async () => {
    mockHeaders.mockResolvedValue(new Headers());
    const res = await meHandler();
    expect(res.status).toBe(401);
  });

  it("stores a SHA-256 hash (not argon2) for the session token", async () => {
    const res = await callSignup({
      email: TEST_USER.email,
      password: TEST_USER.password,
    });
    const body = (await res.json()) as { token: string };

    const session = await db.query.sessions.findFirst({
      where: eq(sessions.tokenHash, hashToken(body.token)),
    });
    expect(session).toBeDefined();
    expect(session!.tokenHash).not.toMatch(/^\$argon2/);
  });
});
