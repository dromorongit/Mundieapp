import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { headers } from "next/headers";
import sharp from "sharp";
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
      }),
    });
    expect(post.media).toEqual({
      key: "posts/abc.webp",
      url: "https://cdn.example.com/posts/abc.webp",
      kind: "image",
    });
    expect(post.content).toBe("with image");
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
});
