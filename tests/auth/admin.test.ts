import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as resetHandler } from "@/app/api/admin/reset-password/route";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { eq } from "drizzle-orm";
import { db, truncateTables } from "@/tests/setup";
import { users } from "@/lib/auth/schema";
import { TEST_USER, TEST_ADMIN } from "@/tests/helpers";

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

async function callSignup(body: Record<string, unknown>) {
  const req = new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  mockNoAuth();
  return signupHandler(req);
}

async function callLogin(body: Record<string, unknown>) {
  const req = new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  mockNoAuth();
  return loginHandler(req);
}

async function callReset(body: Record<string, unknown>, token: string) {
  const req = new Request("http://localhost/api/admin/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  mockWithCookie(token);
  return resetHandler(req);
}

describe("auth/admin-reset", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("rejects non-admin access", async () => {
    await callSignup({ email: TEST_USER.email, password: TEST_USER.password });

    const loginRes = await callLogin({
      emailOrPhone: TEST_USER.email,
      password: TEST_USER.password,
    });
    const body = (await loginRes.json()) as Record<string, unknown>;
    const token = body.token as string;

    const res = await callReset({ emailOrPhone: TEST_USER.email }, token);
    expect(res.status).toBe(403);
  });

  it("rejects reset without auth", async () => {
    const req = new Request("http://localhost/api/admin/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emailOrPhone: TEST_USER.email }),
    });
    mockNoAuth();
    const res = await resetHandler(req);
    expect(res.status).toBe(403);
  });

  it("admin resets user password and returns temp password", async () => {
    // Create regular user
    await callSignup({ email: TEST_USER.email, password: TEST_USER.password });

    // Create admin user
    await callSignup({
      email: TEST_ADMIN.email,
      password: TEST_ADMIN.password,
    });
    const adminUser = await db.query.users.findFirst({
      where: eq(users.email, TEST_ADMIN.email),
    });
    await db.update(users).set({ role: "admin" }).where(eq(users.id, adminUser!.id));

    // Login as admin
    const loginRes = await callLogin({
      emailOrPhone: TEST_ADMIN.email,
      password: TEST_ADMIN.password,
    });
    const body = (await loginRes.json()) as Record<string, unknown>;
    const token = body.token as string;

    // Reset user password
    const res = await callReset({ emailOrPhone: TEST_USER.email }, token);
    expect(res.status).toBe(200);

    const resBody = (await res.json()) as {
      user: { email: string | null; phone: string | null };
      tempPassword: string;
      message: string;
    };
    expect(resBody.tempPassword).toBeDefined();
    expect(typeof resBody.tempPassword).toBe("string");
    expect(resBody.tempPassword.length).toBeGreaterThan(0);
    expect(resBody.user.email).toBe(TEST_USER.email);

    // Verify must_change_password is set
    const updatedUser = await db.query.users.findFirst({
      where: eq(users.email, TEST_USER.email),
    });
    expect(updatedUser?.mustChangePassword).toBe(true);
  });

  it("returns 404 for nonexistent user", async () => {
    // Create admin user
    await callSignup({
      email: TEST_ADMIN.email,
      password: TEST_ADMIN.password,
    });
    const adminUser = await db.query.users.findFirst({
      where: eq(users.email, TEST_ADMIN.email),
    });
    await db.update(users).set({ role: "admin" }).where(eq(users.id, adminUser!.id));

    const loginRes = await callLogin({
      emailOrPhone: TEST_ADMIN.email,
      password: TEST_ADMIN.password,
    });
    const body = (await loginRes.json()) as Record<string, unknown>;
    const token = body.token as string;

    const res = await callReset({ emailOrPhone: "nonexistent@example.com" }, token);
    expect(res.status).toBe(404);
  });
});
