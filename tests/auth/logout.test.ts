import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as logoutHandler } from "@/app/api/auth/logout/route";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { truncateTables } from "@/tests/setup";
import { TEST_USER } from "@/tests/helpers";

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

const mockHeaders = vi.mocked(headers);

function mockNoAuth() {
  mockHeaders.mockResolvedValue(new Headers());
}

function mockWithCookie(token: string) {
  mockHeaders.mockResolvedValue(
    new Headers({ cookie: `mundie_session=${token}` }),
  );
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

async function callLogout(token?: string) {
  if (token) {
    mockWithCookie(token);
  } else {
    mockNoAuth();
  }
  return logoutHandler();
}

describe("auth/logout", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("clears session cookie on logout", async () => {
    await callSignup({ email: TEST_USER.email, password: TEST_USER.password });

    const loginRes = await callLogin({
      emailOrPhone: TEST_USER.email,
      password: TEST_USER.password,
    });
    const body = (await loginRes.json()) as Record<string, unknown>;
    const token = body.token as string;

    const res = await callLogout(token);
    expect(res.status).toBe(200);

    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toContain("mundie_session=");
    expect(setCookie).toContain("Max-Age=0");
  });

  it("returns ok even without a session", async () => {
    const res = await callLogout();
    expect(res.status).toBe(200);
  });
});
