import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { truncateTables } from "@/tests/setup";
import { TEST_USER } from "@/tests/helpers";

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

const mockHeaders = vi.mocked(headers);

// Freeze time so rate-limit windows are deterministic and independent of
// wall-clock time and test order. All requests in a test share one window.
const FIXED_TIME = new Date("2026-01-01T00:00:00.000Z").getTime();

function mockIp(realIp: string, forwardedFor?: string) {
  mockHeaders.mockResolvedValue(
    new Headers({
      "x-real-ip": realIp,
      ...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
    }),
  );
}

function mockNoHeaders() {
  mockHeaders.mockResolvedValue(new Headers());
}

async function callSignup(
  body: Record<string, unknown>,
  realIp?: string,
  forwardedFor?: string,
) {
  const req = new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (realIp) {
    mockIp(realIp, forwardedFor);
  } else {
    mockNoHeaders();
  }
  return signupHandler(req);
}

async function callLogin(
  body: Record<string, unknown>,
  realIp?: string,
  forwardedFor?: string,
) {
  const req = new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (realIp) {
    mockIp(realIp, forwardedFor);
  } else {
    mockNoHeaders();
  }
  return loginHandler(req);
}

describe("auth/rate-limits", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_TIME);
    await truncateTables();
  });

  afterEach(async () => {
    vi.useRealTimers();
    await truncateTables();
  });

  it("allows signup under per-IP limit", async () => {
    for (let i = 0; i < 19; i++) {
      const res = await callSignup(
        { email: `user${i}@example.com`, password: TEST_USER.password },
        "1.2.3.4",
      );
      expect(res.status).toBe(201);
    }

    // 20th should still be allowed (limit is 20)
    const res = await callSignup(
      { email: "user20@example.com", password: TEST_USER.password },
      "1.2.3.4",
    );
    expect(res.status).toBe(201);
  });

  it("blocks signup over per-IP limit", async () => {
    for (let i = 0; i < 20; i++) {
      await callSignup(
        { email: `user${i}@example.com`, password: TEST_USER.password },
        "1.2.3.4",
      );
    }

    const res = await callSignup(
      { email: "user21@example.com", password: TEST_USER.password },
      "1.2.3.4",
    );
    expect(res.status).toBe(429);
  });

  it("does not trust a forged X-Forwarded-For; limits on X-Real-IP", async () => {
    // 20 requests with a forged X-Forwarded-For but one X-Real-IP.
    for (let i = 0; i < 20; i++) {
      await callSignup(
        { email: `user${i}@example.com`, password: TEST_USER.password },
        "1.2.3.4",
        "9.9.9.9",
      );
    }

    // The X-Real-IP bucket is exhausted.
    const res = await callSignup(
      { email: "user20@example.com", password: TEST_USER.password },
      "1.2.3.4",
      "9.9.9.9",
    );
    expect(res.status).toBe(429);

    // A different X-Real-IP is a fresh bucket even if X-Forwarded-For stays forged.
    const fresh = await callSignup(
      { email: "user21@example.com", password: TEST_USER.password },
      "5.6.7.8",
      "9.9.9.9",
    );
    expect(fresh.status).toBe(201);
  });

  it("allows login under per-account limit", async () => {
    await callSignup(
      { email: TEST_USER.email, password: TEST_USER.password },
      "1.2.3.4",
    );

    for (let i = 0; i < 4; i++) {
      const res = await callLogin(
        { emailOrPhone: TEST_USER.email, password: "wrong" },
        "1.2.3.4",
      );
      expect(res.status).toBe(401);
    }

    // 5th should still be allowed (limit is 5)
    const res = await callLogin(
      { emailOrPhone: TEST_USER.email, password: TEST_USER.password },
      "1.2.3.4",
    );
    expect(res.status).toBe(200);
  });

  it("blocks login over per-account limit", async () => {
    await callSignup(
      { email: TEST_USER.email, password: TEST_USER.password },
      "1.2.3.4",
    );

    for (let i = 0; i < 5; i++) {
      await callLogin(
        { emailOrPhone: TEST_USER.email, password: "wrong" },
        "1.2.3.4",
      );
    }

    const res = await callLogin(
      { emailOrPhone: TEST_USER.email, password: TEST_USER.password },
      "1.2.3.4",
    );
    expect(res.status).toBe(429);
  });
});
