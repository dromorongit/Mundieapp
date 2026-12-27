import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";
import { headers } from "next/headers";
import sharp from "sharp";
import { POST as signupHandler } from "@/app/api/auth/signup/route";
import { POST as onboardingHandler } from "@/app/api/profiles/onboarding/route";
import { POST as avatarHandler } from "@/app/api/profiles/avatar/route";
import { GET as meHandler } from "@/app/api/profiles/me/route";
import { processAvatar } from "@/lib/media/service";
import { getDb } from "@/lib/db";
import { profiles } from "@/lib/profiles/schema";
import { eq } from "drizzle-orm";
import { truncateTables } from "@/tests/setup";
import { TEST_USER } from "@/tests/helpers";

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

const mockHeaders = vi.mocked(headers);

const mockSend = vi.fn();

vi.mock("@aws-sdk/client-s3", () => {
  class MockS3Client {
    send = mockSend;
  }
  return {
    S3Client: MockS3Client,
    PutObjectCommand: class {
      constructor(public input: Record<string, unknown> = {}) {}
    },
    DeleteObjectCommand: class {
      constructor(public input: Record<string, unknown> = {}) {}
    },
    GetObjectCommand: class {
      constructor(public input: Record<string, unknown> = {}) {}
    },
  };
});

function mockWithCookie(token: string) {
  mockHeaders.mockResolvedValue(
    new Headers({ cookie: `mundie_session=${token}` }),
  );
}

function mockNoAuth() {
  mockHeaders.mockResolvedValue(new Headers());
}

const originalEnv = process.env;

function setR2Env(enabled: boolean) {
  if (enabled) {
    process.env.R2_ACCOUNT_ID = "test-account";
    process.env.R2_ACCESS_KEY_ID = "test-access-key";
    process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";
    process.env.R2_BUCKET = "test-bucket";
    process.env.R2_PUBLIC_URL = "https://pub.r2.dev";
  } else {
    for (const key of [
      "R2_ACCOUNT_ID",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "R2_BUCKET",
      "R2_PUBLIC_URL",
    ]) {
      delete process.env[key];
    }
  }
}

async function createImageBuffer(format: "jpeg" | "png" | "webp"): Promise<Buffer> {
  return sharp({
    create: {
      width: 1200,
      height: 1200,
      channels: 3,
      background: { r: 255, g: 0, b: 0 },
    },
  })[format]().toBuffer();
}

async function signupAndOnboard() {
  const signupReq = new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(TEST_USER),
  });
  mockNoAuth();
  const signupRes = await signupHandler(signupReq);
  expect(signupRes.status).toBe(201);
  const { user, token } = await signupRes.json();

  const onboardingReq = new Request("http://localhost/api/profiles/onboarding", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: "Ama Mensah",
      username: "amamensah",
      bio: "Computer science student.",
    }),
  });
  mockWithCookie(token as string);
  const onboardingRes = await onboardingHandler(onboardingReq);
  expect(onboardingRes.status).toBe(200);

  return { user, token: token as string };
}

async function uploadAvatarFile(
  token: string,
  file: { buffer: Buffer; contentType?: string; size?: number },
) {
  const formData = new FormData();
  formData.append(
    "file",
    new File([file.buffer as unknown as ArrayBuffer], "avatar", {
      type: file.contentType,
    }),
  );
  const req = new Request("http://localhost/api/profiles/avatar", {
    method: "POST",
    body: formData,
  });
  mockWithCookie(token);
  return avatarHandler(req);
}

function sentCommand(name: string) {
  return mockSend.mock.calls
    .map((call) => call[0])
    .filter(
      (cmd): cmd is { input: Record<string, unknown> } =>
        Boolean(cmd) &&
        typeof cmd === "object" &&
        "constructor" in cmd &&
        (cmd as { constructor: { name: string } }).constructor.name === name,
    );
}

const R2_PUBLIC_URL = "https://pub.r2.dev";

describe("avatar processing", () => {
  beforeEach(async () => {
    await truncateTables();
    setR2Env(true);
    mockSend.mockClear();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("resizes a large JPEG to a 512px-wide WebP and strips metadata", async () => {
    const img = await createImageBuffer("jpeg");
    const result = await processAvatar({
      buffer: img,
      contentType: "image/jpeg",
      size: img.length,
    });
    expect(result.contentType).toBe("image/webp");
    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBeLessThanOrEqual(512);
    expect(meta.height).toBeLessThanOrEqual(512);
    expect(meta.exif).toBeUndefined();
    expect(meta.iptc).toBeUndefined();
    expect(result.buffer.length).toBeLessThan(img.length);
  });

  it("does not enlarge a small image", async () => {
    const img = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: { r: 0, g: 0, b: 0 },
      },
    }).png().toBuffer();
    const result = await processAvatar({
      buffer: img,
      contentType: "image/png",
    });
    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(100);
    expect(meta.height).toBe(100);
  });

  it.each([
    ["a text file is rejected", Buffer.from("not an image", "utf8")],
    ["a file with wrong magic bytes is rejected", Buffer.from([0x00, 0x00, 0x00, 0x00])],
  ])("rejects %s", async (_label, buffer) => {
    await expect(
      processAvatar({ buffer, contentType: "image/jpeg" }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("rejects files larger than 5 MB", async () => {
    const jpeg = await createImageBuffer("jpeg");
    const oversized = Buffer.concat([jpeg, Buffer.alloc(6 * 1024 * 1024)]);
    await expect(
      processAvatar({
        buffer: oversized,
        contentType: "image/jpeg",
        size: oversized.length,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("accepts JPEG, PNG, and WebP inputs", async () => {
    for (const format of ["jpeg", "png", "webp"] as const) {
      const img = await createImageBuffer(format);
      const result = await processAvatar({
        buffer: img,
        contentType: `image/${format}`,
        size: img.length,
      });
      expect(result.contentType).toBe("image/webp");
      const meta = await sharp(result.buffer).metadata();
      expect(meta.format).toBe("webp");
      expect(meta.width).toBeLessThanOrEqual(512);
    }
  });
});

describe("POST /api/profiles/avatar", () => {
  beforeEach(async () => {
    await truncateTables();
    setR2Env(true);
    mockSend.mockClear();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("requires authentication", async () => {
    const jpeg = await createImageBuffer("jpeg");
    const res = await uploadAvatarFile("dummy-token", {
      buffer: jpeg,
      contentType: "image/jpeg",
      size: jpeg.length,
    });
    expect(res.status).toBe(401);
  });

  it("returns 500 when R2 is not configured", async () => {
    setR2Env(false);
    const { token } = await signupAndOnboard();
    const jpeg = await createImageBuffer("jpeg");
    const res = await uploadAvatarFile(token, {
      buffer: jpeg,
      contentType: "image/jpeg",
      size: jpeg.length,
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toContain("not configured");
  });

  it("rejects non-image files", async () => {
    const { token } = await signupAndOnboard();
    const res = await uploadAvatarFile(token, {
      buffer: Buffer.from("not an image", "utf8"),
      contentType: "image/jpeg",
      size: 16,
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it("rejects files larger than 5 MB", async () => {
    const { token } = await signupAndOnboard();
    const res = await uploadAvatarFile(token, {
      buffer: Buffer.alloc(6 * 1024 * 1024),
      contentType: "image/jpeg",
      size: 6 * 1024 * 1024,
    });
    expect(res.status).toBe(400);
  });

  it("uploads a JPEG avatar and stores the key on the profile", async () => {
    const { user, token } = await signupAndOnboard();
    const jpeg = await createImageBuffer("jpeg");
    const res = await uploadAvatarFile(token, {
      buffer: jpeg,
      contentType: "image/jpeg",
      size: jpeg.length,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.key).toBe("string");
    expect(body.key).toMatch(/^avatars\/.+\.webp$/);
    expect(body.url).toBe(`${R2_PUBLIC_URL}/${body.key}`);

    const put = sentCommand("PutObjectCommand").pop();
    expect(put).toBeDefined();
    expect(put!.input.Key).toBe(body.key);
    expect(put!.input.Bucket).toBe("test-bucket");
    expect(put!.input.ContentType).toBe("image/webp");
    expect(Buffer.isBuffer(put!.input.Body)).toBe(true);

    const db = getDb({ profiles });
    if (!db) throw new Error("Database unavailable");
    const row = await db.query.profiles.findFirst({
      where: eq(profiles.userId, user.id),
      columns: { avatarKey: true },
    });
    expect(row?.avatarKey).toBe(body.key);
  });

  it("uploads PNG and WebP avatars", async () => {
    const { token } = await signupAndOnboard();
    for (const format of ["png", "webp"] as const) {
      const img = await createImageBuffer(format);
      const res = await uploadAvatarFile(token, {
        buffer: img,
        contentType: `image/${format}`,
        size: img.length,
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.key).toMatch(/\.webp$/);
    }
  });

  it("deletes the old avatar when a new one is uploaded", async () => {
    const { user, token } = await signupAndOnboard();
    const jpeg = await createImageBuffer("jpeg");

    const first = await uploadAvatarFile(token, {
      buffer: jpeg,
      contentType: "image/jpeg",
      size: jpeg.length,
    });
    expect(first.status).toBe(200);
    const firstKey = (await first.json()).key;

    mockSend.mockClear();
    const png = await createImageBuffer("png");
    const second = await uploadAvatarFile(token, {
      buffer: png,
      contentType: "image/png",
      size: png.length,
    });
    expect(second.status).toBe(200);
    const secondKey = (await second.json()).key;
    expect(secondKey).not.toBe(firstKey);

    const deletes = sentCommand("DeleteObjectCommand");
    expect(deletes.some((cmd) => cmd.input.Key === firstKey)).toBe(true);

    const db = getDb({ profiles });
    if (!db) throw new Error("Database unavailable");
    const row = await db.query.profiles.findFirst({
      where: eq(profiles.userId, user.id),
      columns: { avatarKey: true },
    });
    expect(row?.avatarKey).toBe(secondKey);
  });

  it("exposes the avatar URL on GET /api/profiles/me", async () => {
    const { token } = await signupAndOnboard();
    const jpeg = await createImageBuffer("jpeg");
    const res = await uploadAvatarFile(token, {
      buffer: jpeg,
      contentType: "image/jpeg",
      size: jpeg.length,
    });
    expect(res.status).toBe(200);
    const { key } = await res.json();

    mockWithCookie(token);
    const me = await meHandler();
    expect(me.status).toBe(200);
    const body = await me.json();
    expect(body.profile.avatarUrl).toBe(`${R2_PUBLIC_URL}/${key}`);
  });
});
