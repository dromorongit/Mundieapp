import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { truncateTables } from "@/tests/setup";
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

async function callLogin(body: Record<string, unknown>) {
  const req = new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  mockNoAuth();
  return loginHandler(req);
}

describe("auth/login", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("logs in with email and password", async () => {
    await callSignup({ email: TEST_USER.email, password: TEST_USER.password });

    const res = await callLogin({
      emailOrPhone: TEST_USER.email,
      password: TEST_USER.password,
    });
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      user: { email: string | null; phone: string | null; role: string };
      token: string;
    };
    expect(body.user.email).toBe(TEST_USER.email);
    expect(body.token).toBeDefined();
    expect(res.headers.get("set-cookie")).toContain("mundie_session=");
  });

  it("logs in with phone and password", async () => {
    await callSignup({ phone: TEST_USER.phone, password: TEST_USER.password });

    const res = await callLogin({
      emailOrPhone: TEST_USER.phone,
      password: TEST_USER.password,
    });
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      user: { email: string | null; phone: string | null; role: string };
      token: string;
    };
    expect(body.user.phone).toBe(TEST_USER.phone);
  });

  it("rejects wrong password", async () => {
    await callSignup({ email: TEST_USER.email, password: TEST_USER.password });

    const res = await callLogin({
      emailOrPhone: TEST_USER.email,
      password: "WrongPass123!",
    });
    expect(res.status).toBe(401);

    const body = (await res.json()) as Record<string, unknown>;
    expect(body.error).toBe("Invalid email/phone or password");
  });

  it("rejects login for nonexistent user", async () => {
    const res = await callLogin({
      emailOrPhone: TEST_USER.email,
      password: TEST_USER.password,
    });
    expect(res.status).toBe(401);
  });

  it("rejects missing credentials", async () => {
    const res = await callLogin({ emailOrPhone: "", password: "" });
    expect(res.status).toBe(400);
  });
});
