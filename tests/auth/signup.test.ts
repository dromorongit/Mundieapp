import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { eq } from "drizzle-orm";
import { db, truncateTables } from "@/tests/setup";
import { users } from "@/lib/auth/schema";
import { TEST_USER } from "@/tests/helpers";

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

const mockHeaders = vi.mocked(headers);

function mockNoAuth() {
  mockHeaders.mockResolvedValue(new Headers());
}

async function callSignup(body: Record<string, unknown>) {
  const req = new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  mockNoAuth();
  return signupHandler(req);
}

describe("auth/signup", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("creates a user with email and password", async () => {
    const res = await callSignup({
      email: TEST_USER.email,
      password: TEST_USER.password,
    });
    expect(res.status).toBe(201);

    const body = (await res.json()) as {
      user: { email: string | null; phone: string | null; role: string };
      token: string;
    };
    expect(body.user.email).toBe(TEST_USER.email);
    expect(body.user.phone).toBeNull();
    expect(body.token).toBeDefined();
    expect(res.headers.get("set-cookie")).toContain("mundie_session=");
    expect(res.headers.get("set-cookie")).toContain("HttpOnly");
    expect(res.headers.get("set-cookie")).toContain("SameSite=Lax");
  });

  it("creates a user with phone only", async () => {
    const res = await callSignup({
      phone: TEST_USER.phone,
      password: TEST_USER.password,
    });
    expect(res.status).toBe(201);

    const body = (await res.json()) as {
      user: { email: string | null; phone: string | null; role: string };
      token: string;
    };
    expect(body.user.phone).toBe(TEST_USER.phone);
    expect(body.user.email).toBeNull();
  });

  it("normalizes email to lowercase", async () => {
    await callSignup({
      email: "Test@Example.COM",
      password: TEST_USER.password,
    });

    const user = await db.query.users.findFirst({
      where: eq(users.email, "test@example.com"),
    });
    expect(user).toBeDefined();
  });

  it("normalizes Ghana phone to +233 format", async () => {
    await callSignup({
      phone: "0201234567",
      password: TEST_USER.password,
    });

    const user = await db.query.users.findFirst({
      where: eq(users.phone, "+233201234567"),
    });
    expect(user).toBeDefined();
  });

  it("rejects signup with no email and no phone", async () => {
    const res = await callSignup({ password: TEST_USER.password });
    expect(res.status).toBe(400);
  });

  it("rejects short password", async () => {
    const res = await callSignup({
      email: TEST_USER.email,
      password: "short",
    });
    expect(res.status).toBe(400);
  });

  it("rejects duplicate email", async () => {
    await callSignup({ email: TEST_USER.email, password: TEST_USER.password });
    const res = await callSignup({ email: TEST_USER.email, password: TEST_USER.password });
    expect(res.status).toBe(409);
  });

  it("rejects duplicate phone", async () => {
    await callSignup({ phone: TEST_USER.phone, password: TEST_USER.password });
    const res = await callSignup({ phone: TEST_USER.phone, password: TEST_USER.password });
    expect(res.status).toBe(409);
  });
});
