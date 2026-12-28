import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";
import { headers } from "next/headers";
import sharp from "sharp";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { posts } from "@/lib/posts/schema";
import { media } from "@/lib/media/schema";
import {
  POST as createPostHandler,
  GET as listPostsHandler,
} from "@/app/api/posts/route";
import {
  GET as getPostHandler,
  DELETE as deletePostHandler,
} from "@/app/api/posts/[id]/route";
import {
  createPost,
  getPost,
  listPostsByUser,
  deletePost,
} from "@/lib/posts/service";
import { processPostImage } from "@/lib/media/service";
import { createUser, createSession } from "@/lib/auth/service";
import { truncateTables } from "@/tests/setup";

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

const mockHeaders = vi.mocked(headers);

const mockSend = vi.fn();

vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class {
    send = mockSend;
  },
  PutObjectCommand: class {
    constructor(public input: Record<string, unknown> = {}) {}
  },
  DeleteObjectCommand: class {
    constructor(public input: Record<string, unknown> = {}) {}
  },
  GetObjectCommand: class {
    constructor(public input: Record<string, unknown> = {}) {}
  },
}));

function mockAuth(token: string | null) {
  mockHeaders.mockResolvedValue(
    new Headers(token ? { authorization: `Bearer ${token}` } : {}),
  );
}

async function createTestUser() {
  const user = await createUser({
    email: `posting-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
    password: "TestPass123!",
  });
  const { token } = await createSession({ userId: user.id });
  return { user, token };
}

async function makeImageBuffer(): Promise<Buffer> {
  return sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 255, g: 0, b: 0 } },
  })
    .png()
    .toBuffer();
}

async function createImage(
  format: "jpeg" | "png" | "webp",
  width: number,
  height: number,
): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 255, g: 0, b: 0 } },
  })[format]().toBuffer();
}

function exifApp1Segment(orientation: number): Buffer {
  const value = Buffer.alloc(2);
  value.writeUInt16BE(orientation, 0);
  const entry = Buffer.concat([
    Buffer.from([0x01, 0x12]), // Orientation tag
    Buffer.from([0x00, 0x03]), // SHORT
    Buffer.from([0x00, 0x00, 0x00, 0x01]), // count 1
    value,
    Buffer.alloc(2),
  ]);
  const tiff = Buffer.concat([
    Buffer.from([0x4d, 0x4d, 0x00, 0x2a]), // big-endian TIFF, magic 42
    Buffer.from([0x00, 0x00, 0x00, 0x08]), // IFD0 offset
    Buffer.from([0x00, 0x01]), // one entry
    entry,
    Buffer.alloc(4), // next IFD offset
  ]);
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "ascii"), tiff]);
  const length = 2 + payload.length;
  return Buffer.concat([
    Buffer.from([0xff, 0xe1]),
    Buffer.from([(length >>> 8) & 0xff, length & 0xff]),
    payload,
  ]);
}

function mockWithR2(enabled: boolean) {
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

const originalEnv = process.env;

async function callCreate(token: string | null, body: FormData) {
  mockAuth(token);
  const req = new Request("http://localhost/api/posts", {
    method: "POST",
    body,
  });
  return createPostHandler(req);
}

async function callList(
  token: string | null,
  userId: string,
  cursor?: string | null,
  limit?: number,
) {
  mockAuth(token);
  const url = new URL("http://localhost/api/posts");
  url.searchParams.set("userId", userId);
  if (cursor) url.searchParams.set("cursor", cursor);
  if (limit != null) url.searchParams.set("limit", String(limit));
  return listPostsHandler(new Request(url.toString()));
}

async function callGet(token: string | null, id: string) {
  mockAuth(token);
  const req = new Request(`http://localhost/api/posts/${id}`);
  return getPostHandler(req, { params: Promise.resolve({ id }) });
}

async function callDelete(token: string | null, id: string) {
  mockAuth(token);
  const req = new Request(`http://localhost/api/posts/${id}`, { method: "DELETE" });
  return deletePostHandler(req, { params: Promise.resolve({ id }) });
}

describe("posts", () => {
  beforeEach(async () => {
    await truncateTables();
  });

  afterEach(async () => {
    await truncateTables();
  });

  it("requires authentication to create a post", async () => {
    const fd = new FormData();
    fd.set("content", "hello");
    const res = await callCreate(null, fd);
    expect(res.status).toBe(401);
  });

  it("creates a text post", async () => {
    const { token } = await createTestUser();
    const fd = new FormData();
    fd.set("content", "Hello, Mundie!");
    const res = await callCreate(token, fd);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.post.content).toBe("Hello, Mundie!");
    expect(body.post.media).toBeNull();
    expect(typeof body.post.id).toBe("string");
  });

  it("rejects text over 500 characters", async () => {
    const { token } = await createTestUser();
    const fd = new FormData();
    fd.set("content", "a".repeat(501));
    const res = await callCreate(token, fd);
    expect(res.status).toBe(400);
  });

  it("allows exactly 500 characters", async () => {
    const { token } = await createTestUser();
    const fd = new FormData();
    fd.set("content", "a".repeat(500));
    const res = await callCreate(token, fd);
    expect(res.status).toBe(201);
  });

  it("rejects a post with neither text nor image", async () => {
    const { token } = await createTestUser();
    const fd = new FormData();
    const res = await callCreate(token, fd);
    expect(res.status).toBe(400);
  });

  it("creates a post with an image via service-level DI", async () => {
    const { user } = await createTestUser();
    const post = await createPost({
      authorId: user.id,
      content: "with image",
      imageFile: { buffer: Buffer.from("fake"), contentType: "image/png" },
      uploadImage: async () => ({
        key: "posts/abc.webp",
        url: "https://cdn.example.com/posts/abc.webp",
        width: 800,
        height: 600,
      }),
    });
    expect(post.media).toEqual({
      key: "posts/abc.webp",
      url: "https://cdn.example.com/posts/abc.webp",
      width: 800,
      height: 600,
      kind: "image",
    });
    expect(post.content).toBe("with image");
  });

  describe("processPostImage", () => {
    it("converts JPEG, PNG, and WebP to WebP within 1080px", async () => {
      for (const format of ["jpeg", "png", "webp"] as const) {
        const img = await createImage(format, 1600, 1200);
        const result = await processPostImage({
          buffer: img,
          contentType: `image/${format}`,
          size: img.length,
        });
        expect(result.contentType).toBe("image/webp");
        const meta = await sharp(result.buffer).metadata();
        expect(meta.format).toBe("webp");
        expect(meta.width).toBeLessThanOrEqual(1080);
        expect(meta.height).toBeLessThanOrEqual(1080);
      }
    });

    it("applies EXIF rotation and strips metadata", async () => {
      const base = await createImage("jpeg", 400, 600);
      const withExif = Buffer.concat([
        base.subarray(0, 2),
        exifApp1Segment(6), // orientation 6: rotate 90 degrees clockwise
        base.subarray(2),
      ]);
      const result = await processPostImage({
        buffer: withExif,
        contentType: "image/jpeg",
        size: withExif.length,
      });
      const meta = await sharp(result.buffer).metadata();
      expect(meta.format).toBe("webp");
      expect(meta.width).toBe(600);
      expect(meta.height).toBe(400);
      expect(meta.exif).toBeUndefined();
      expect(meta.iptc).toBeUndefined();
    });

    it("does not enlarge a small image", async () => {
      const img = await createImage("png", 300, 300);
      const result = await processPostImage({
        buffer: img,
        contentType: "image/png",
        size: img.length,
      });
      const meta = await sharp(result.buffer).metadata();
      expect(meta.width).toBe(300);
      expect(meta.height).toBe(300);
    });

    it("rejects files larger than 10 MB", async () => {
      const jpeg = await createImage("jpeg", 100, 100);
      const oversized = Buffer.concat([jpeg, Buffer.alloc(11 * 1024 * 1024)]);
      await expect(
        processPostImage({
          buffer: oversized,
          contentType: "image/jpeg",
          size: oversized.length,
        }),
      ).rejects.toMatchObject({ status: 400 });
    });

    it.each([
      ["a text file", Buffer.from("not an image", "utf8")],
      ["wrong magic bytes", Buffer.from([0x00, 0x00, 0x00, 0x00])],
    ])("rejects %s", async (_label, buffer) => {
      await expect(
        processPostImage({ buffer, contentType: "image/jpeg" }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  it("processPostImage converts a PNG to webp", async () => {
    const buffer = await makeImageBuffer();
    const result = await processPostImage({
      buffer,
      contentType: "image/png",
      size: buffer.length,
    });
    expect(result.contentType).toBe("image/webp");
    expect(result.buffer.length).toBeGreaterThan(0);
  });

  it("requires authentication to get a post", async () => {
    const res = await callGet(null, "00000000-0000-0000-0000-000000000000");
    expect(res.status).toBe(401);
  });

  it("gets a post by id", async () => {
    const { token, user } = await createTestUser();
    const fd = new FormData();
    fd.set("content", "get me");
    const createRes = await callCreate(token, fd);
    const { post } = await createRes.json();

    const res = await callGet(token, post.id);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.post.id).toBe(post.id);
    expect(body.post.authorId).toBe(user.id);
  });

  it("returns 404 for a missing post", async () => {
    const { token } = await createTestUser();
    const res = await callGet(token, "00000000-0000-0000-0000-000000000000");
    expect(res.status).toBe(404);
  });

  it("lists a user's posts with cursor pagination, newest first", async () => {
    const { token, user } = await createTestUser();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const fd = new FormData();
      fd.set("content", `post ${i}`);
      const res = await callCreate(token, fd);
      const body = await res.json();
      expect(res.status).toBe(201);
      ids.push(body.post.id);
    }

    const first = await callList(token, user.id, null, 2);
    expect(first.status).toBe(200);
    const firstBody = await first.json();
    expect(firstBody.posts.length).toBe(2);
    expect(firstBody.nextCursor).toBeDefined();

    const second = await callList(token, user.id, firstBody.nextCursor, 2);
    expect(second.status).toBe(200);
    const secondBody = await second.json();
    expect(secondBody.posts.length).toBe(1);
    expect(secondBody.nextCursor).toBeNull();

    const allIds = [
      firstBody.posts[0].id,
      firstBody.posts[1].id,
      secondBody.posts[0].id,
    ];
    expect(allIds).toEqual([ids[2], ids[1], ids[0]]);
  });

  it("listPostsByUser service returns cursor and nextCursor", async () => {
    const { user } = await createTestUser();
    await createPost({ authorId: user.id, content: "a", imageFile: null });
    await createPost({ authorId: user.id, content: "b", imageFile: null });
    const first = await listPostsByUser({ userId: user.id, limit: 1 });
    expect(first.posts.length).toBe(1);
    expect(first.nextCursor).toBeDefined();
    const second = await listPostsByUser({ userId: user.id, cursor: first.nextCursor, limit: 1 });
    expect(second.posts.length).toBe(1);
    expect(second.nextCursor).toBeNull();
  });

  it("requires authentication to delete a post", async () => {
    const res = await callDelete(null, "00000000-0000-0000-0000-000000000000");
    expect(res.status).toBe(401);
  });

  it("deletes the post owner's own post", async () => {
    const { token } = await createTestUser();
    const fd = new FormData();
    fd.set("content", "delete me");
    const createRes = await callCreate(token, fd);
    const { post } = await createRes.json();

    const del = await callDelete(token, post.id);
    expect(del.status).toBe(204);

    const res = await callGet(token, post.id);
    expect(res.status).toBe(404);
  });

  it("rejects deleting another user's post", async () => {
    const { token: ownerToken } = await createTestUser();
    const { token: otherToken } = await createTestUser();

    const fd = new FormData();
    fd.set("content", "owned");
    const createRes = await callCreate(ownerToken, fd);
    const { post } = await createRes.json();

    const del = await callDelete(otherToken, post.id);
    expect(del.status).toBe(403);

    const res = await callGet(ownerToken, post.id);
    expect(res.status).toBe(200);
  });

  it("deletePost service enforces ownership", async () => {
    const { user: owner } = await createTestUser();
    const { user: other } = await createTestUser();
    const post = await createPost({ authorId: owner.id, content: "owned", imageFile: null });

    await expect(deletePost(post.id, other.id)).rejects.toMatchObject({ status: 403 });
    await expect(deletePost("00000000-0000-0000-0000-000000000000", owner.id)).rejects.toMatchObject({ status: 404 });

    await deletePost(post.id, owner.id);
    await expect(getPost(post.id)).resolves.toBeNull();
  });

  it("rate limits post creation per user", async () => {
    const { token } = await createTestUser();

    for (let i = 0; i < 20; i++) {
      const fd = new FormData();
      fd.set("content", `rate ${i}`);
      const res = await callCreate(token, fd);
      expect(res.status).toBe(201);
    }

    const fd = new FormData();
    fd.set("content", "over limit");
    const res = await callCreate(token, fd);
    expect(res.status).toBe(429);
  });

  describe("create post with image (R2 mocked)", () => {
    beforeEach(async () => {
      await truncateTables();
      mockWithR2(true);
      mockSend.mockClear();
    });

    afterEach(() => {
      mockWithR2(false);
    });

    afterAll(() => {
      process.env = originalEnv;
    });

    it("uploads to R2 and stores width and height on the media row", async () => {
      const { token } = await createTestUser();
      const img = await createImage("jpeg", 1500, 900);

      const fd = new FormData();
      fd.set("content", "wide image");
      fd.set("file", new File([img as unknown as ArrayBuffer], "photo.jpg", {
        type: "image/jpeg",
      }));
      mockAuth(token);
      const res = await createPostHandler(
        new Request("http://localhost/api/posts", {
          method: "POST",
          body: fd,
        }),
      );
      expect(res.status).toBe(201);
      const { post } = await res.json();

      const puts = sentCommand("PutObjectCommand");
      expect(puts.length).toBeGreaterThan(0);
      expect(puts.some((p) => p.input.ContentType === "image/webp")).toBe(true);

      const db = getDb({ posts, media });
      if (!db) throw new Error("Database unavailable");
      const row = await db.query.media.findFirst({
        where: eq(media.postId, post.id),
        columns: { key: true, width: true, height: true, url: true },
      });
      expect(row).toBeDefined();
      expect(row!.width).toBe(1080);
      expect(row!.height).toBe(648);
      expect(typeof row!.key).toBe("string");
      expect(row!.url).toBe(`https://pub.r2.dev/${row!.key}`);
      expect(puts.some((p) => p.input.Key === row!.key)).toBe(true);
    });

    it("deletes the image from R2 when the post is deleted", async () => {
      const { token } = await createTestUser();
      const img = await createImage("png", 400, 400);

      const fd = new FormData();
      fd.set("content", "temporary");
      fd.set("file", new File([img as unknown as ArrayBuffer], "photo.png", {
        type: "image/png",
      }));
      mockAuth(token);
      const createRes = await createPostHandler(
        new Request("http://localhost/api/posts", {
          method: "POST",
          body: fd,
        }),
      );
      expect(createRes.status).toBe(201);
      const { post } = await createRes.json();

      const db = getDb({ posts, media });
      if (!db) throw new Error("Database unavailable");
      const row = await db.query.media.findFirst({
        where: eq(media.postId, post.id),
        columns: { key: true },
      });
      expect(row?.key).toBeDefined();

      mockSend.mockClear();
      const del = await callDelete(token, post.id);
      expect(del.status).toBe(204);

      const deletes = sentCommand("DeleteObjectCommand");
      expect(deletes.some((d) => d.input.Key === row!.key)).toBe(true);

      expect(await db.query.media.findFirst({ where: eq(media.postId, post.id) })).toBeUndefined();

      const res = await callGet(token, post.id);
      expect(res.status).toBe(404);
    });
  });
});
