import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { POST as onboardingHandler } from "@/app/api/profiles/onboarding/route";
import { GET as meHandler } from "@/app/api/profiles/me/route";
import { PATCH as mePatchHandler } from "@/app/api/profiles/me/route";
import { GET as profileHandler } from "@/app/api/profiles/[username]/route";
import { truncateTables } from "@/tests/setup";
import { TEST_USER } from "@/tests/helpers";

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

async function getToken(body?: Record<string, unknown>) {
  const res = await callSignup(body ?? {
    email: TEST_USER.email,
    password: TEST_USER.password,
  });
  expect(res.status).toBe(201);
  const data = await res.json();
  return data.token as string;
}

async function callOnboarding(token: string, body: Record<string, unknown>) {
  const req = new Request("http://localhost/api/profiles/onboarding", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  mockWithCookie(token);
  return onboardingHandler(req);
}

async function callMe(token: string) {
  mockWithCookie(token);
  return meHandler();
}

async function callMePatch(token: string, body: Record<string, unknown>) {
  const req = new Request("http://localhost/api/profiles/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  mockWithCookie(token);
  return mePatchHandler(req);
}

async function callProfile(token: string, username: string) {
  const req = new Request(`http://localhost/api/profiles/${username}`, {
    headers: { "Content-Type": "application/json" },
  });
  mockWithCookie(token);
  return profileHandler(req, { params: Promise.resolve({ username }) });
}

describe("profiles", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("requires authentication to create a profile", async () => {
    const res = await callOnboarding("dummy-token", {
      displayName: "Ama Mensah",
      username: "amamensah",
    });
    expect(res.status).toBe(401);
  });

  it("requires authentication to read own profile", async () => {
    const res = await callMe("dummy-token");
    expect(res.status).toBe(401);
  });

  it("requires authentication to update own profile", async () => {
    const res = await callMePatch("dummy-token", { displayName: "Ama Mensah" });
    expect(res.status).toBe(401);
  });

  it("requires authentication to view a profile by username", async () => {
    const res = await callProfile("dummy-token", "amamensah");
    expect(res.status).toBe(401);
  });

  it("returns no profile for a user without one", async () => {
    const token = await getToken();
    const res = await callMe(token);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.profile).toBeNull();
  });

  it("creates a profile via onboarding and never exposes email or phone", async () => {
    const token = await getToken();

    const res = await callOnboarding(token, {
      displayName: "Ama Mensah",
      username: "amamensah",
      bio: "Computer science student at Legon.",
      universityId: null,
    });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.profile.username).toBe("amamensah");
    expect(body.profile.displayName).toBe("Ama Mensah");
    expect(body.profile.bio).toBe("Computer science student at Legon.");
    expect(body.profile.email).toBeUndefined();
    expect(body.profile.phone).toBeUndefined();

    const meRes = await callMe(token);
    expect(meRes.status).toBe(200);
    const meBody = await meRes.json();
    expect(meBody.profile.username).toBe("amamensah");
    const payload = JSON.stringify(meBody);
    expect(payload).not.toContain(TEST_USER.email);
    expect(payload).not.toContain(TEST_USER.phone);
  });

  it("rejects creating a second profile", async () => {
    const token = await getToken();
    await callOnboarding(token, {
      displayName: "Ama Mensah",
      username: "amamensah",
    });
    const res = await callOnboarding(token, {
      displayName: "Ama Mensah",
      username: "amamensah2",
    });
    expect(res.status).toBe(409);
  });

  it("rejects invalid onboarding input", async () => {
    const token = await getToken();

    const cases = [
      { body: { username: "amamensah" }, label: "missing display name" },
      { body: { displayName: "Ama" }, label: "missing username" },
      { body: { displayName: "Ama", username: "ab" }, label: "username too short" },
      { body: { displayName: "Ama", username: "AmaMensah" }, label: "username not lowercase" },
      { body: { displayName: "Ama", username: "admin" }, label: "reserved username" },
      {
        body: {
          displayName: "Ama",
          username: "amamensah",
          bio: "x".repeat(161),
        },
        label: "bio too long",
      },
    ];

    for (const { body } of cases) {
      const res = await callOnboarding(token, body);
      expect(res.status).toBe(400);
      const bodyText = await res.json();
      expect(bodyText.error).toBeDefined();
    }
  });

  it("gets a profile by username with zero counts and no contact info", async () => {
    const token = await getToken();
    await callOnboarding(token, {
      displayName: "Ama Mensah",
      username: "amamensah",
      bio: "Hi.",
    });

    const res = await callProfile(token, "amamensah");
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.profile.username).toBe("amamensah");
    expect(body.profile.displayName).toBe("Ama Mensah");
    expect(body.profile.email).toBeUndefined();
    expect(body.profile.phone).toBeUndefined();
    expect(body.profile.userId).toBeUndefined();
    expect(body.counts).toEqual({ posts: 0, followers: 0, following: 0 });

    const payload = JSON.stringify(body);
    expect(payload).not.toContain(TEST_USER.email);
    expect(payload).not.toContain(TEST_USER.phone);
  });

  it("is case-insensitive for username lookup", async () => {
    const token = await getToken();
    const onboardingRes = await callOnboarding(token, {
      displayName: "Ama Mensah",
      username: "amamensah",
    });
    expect(onboardingRes.status).toBe(200);

    const res = await callProfile(token, "amamensah".toUpperCase());
    expect(res.status).toBe(200);
  });

  it("returns 404 for an unknown username", async () => {
    const token = await getToken();
    const res = await callProfile(token, "nonexistent");
    expect(res.status).toBe(404);
  });

  it("updates own profile via PATCH", async () => {
    const token = await getToken();
    await callOnboarding(token, {
      displayName: "Ama Mensah",
      username: "amamensah",
    });

    const res = await callMePatch(token, {
      displayName: "Ama M.",
      bio: "Updated bio.",
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.profile.displayName).toBe("Ama M.");
    expect(body.profile.bio).toBe("Updated bio.");
    expect(body.profile.username).toBe("amamensah");
  });

  it("rejects taking an already taken username on update", async () => {
    const tokenA = await getToken({ email: "userA@example.com", password: TEST_USER.password });
    const tokenB = await getToken({ email: "userB@example.com", password: TEST_USER.password });

    await callOnboarding(tokenA, {
      displayName: "Ada",
      username: "ada",
    });
    await callOnboarding(tokenB, {
      displayName: "Bob",
      username: "bob",
    });

    const res = await callMePatch(tokenA, { username: "bob" });
    expect(res.status).toBe(409);
  });
});
