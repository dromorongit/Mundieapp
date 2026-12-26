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

function mockIp(ip: string) {
  mockHeaders.mockResolvedValue(
    new Headers({ "x-forwarded-for": ip }),
  );
}

function mockNoHeaders() {
  mockHeaders.mockResolvedValue(new Headers());
}

async function callSignup(
  body: Record<string, unknown>,
  ip?: string,
) {
  const req = new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (ip) {
    mockIp(ip);
  } else {
    mockNoHeaders();
  }
  return signupHandler(req);
}

async function callLogin(
  body: Record<string, unknown>,
  ip?: string,
) {
  const req = new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (ip) {
    mockIp(ip);
  } else {
    mockNoHeaders();
  }
  return loginHandler(req);
}

describe("auth/rate-limits", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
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
