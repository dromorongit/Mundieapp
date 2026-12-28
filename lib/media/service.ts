import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { profiles } from "@/lib/profiles/schema";
import {
  avatarUrl,
  deleteObject,
  getR2Bucket,
  getR2Client,
  publicUrl,
  putObject,
} from "@/lib/media/r2";
import sharp from "sharp";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_WIDTH = 512;

type UploadedFile = {
  buffer: Buffer;
  contentType?: string | null;
  size?: number | null;
  name?: string | null;
};

export class MediaError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const MAGIC_BYTES: Record<string, Buffer> = {
  "image/jpeg": Buffer.from([0xff, 0xd8, 0xff]),
  "image/png": Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  "image/webp": Buffer.from([0x52, 0x49, 0x46, 0x46]),
};

const VALID_FORMATS = ["jpeg", "png", "webp"];

function normalizeContentType(hint: string): string | null {
  const t = hint.trim().toLowerCase();
  if (t === "image/jpg") return "image/jpeg";
  if (t === "image/jpeg" || t === "image/png" || t === "image/webp") return t;
  return null;
}

function assertMagicBytes(buffer: Buffer, hint: string | null | undefined): void {
  const type = hint ? normalizeContentType(String(hint)) : null;
  if (!type) {
    throw new MediaError(400, "Avatar must be a JPEG, PNG, or WebP image.");
  }
  const magic = MAGIC_BYTES[type];
  if (!magic || buffer.length < magic.length) {
    throw new MediaError(400, "Avatar must be a JPEG, PNG, or WebP image.");
  }
  if (!buffer.subarray(0, magic.length).equals(magic)) {
    throw new MediaError(400, "Avatar file is not a valid JPEG, PNG, or WebP image.");
  }
  if (type === "image/webp" && (buffer.length < 12 || buffer.subarray(8, 12).toString("ascii") !== "WEBP")) {
    throw new MediaError(400, "Avatar file is not a valid WebP image.");
  }
}

export async function processAvatar(file: UploadedFile): Promise<{
  buffer: Buffer;
  contentType: string;
}> {
  if (!file.buffer || file.buffer.length === 0) {
    throw new MediaError(400, "Avatar file is required.");
  }
  if ((file.size ?? file.buffer.length) > MAX_AVATAR_BYTES) {
    throw new MediaError(400, "Avatar must be at most 5 MB.");
  }

  assertMagicBytes(file.buffer, file.contentType ?? null);

  let metadata: Awaited<ReturnType<InstanceType<typeof sharp>["metadata"]>>;
  try {
    metadata = await sharp(file.buffer).metadata();
  } catch {
    throw new MediaError(400, "Avatar file is not a valid image.");
  }
  if (!metadata.format || !VALID_FORMATS.includes(metadata.format)) {
    throw new MediaError(400, "Avatar must be a JPEG, PNG, or WebP image.");
  }

  const processed = await sharp(file.buffer)
    .resize({ width: AVATAR_WIDTH, withoutEnlargement: true, fit: "inside" })
    .webp({ quality: 80, effort: 4 })
    .toBuffer();

  return { buffer: processed, contentType: "image/webp" };
}

export interface AvatarUploadResult {
  key: string;
  url: string | null;
}

export async function uploadAvatar(
  userId: string,
  file: UploadedFile,
): Promise<AvatarUploadResult> {
  const { buffer, contentType } = await processAvatar(file);

  const client = getR2Client();
  const bucket = getR2Bucket();
  if (!client || !bucket) {
    throw new MediaError(500, "Avatar storage is not configured on this server.");
  }

  const db = getDb({ profiles });
  if (!db) {
    throw new MediaError(500, "Database is not available.");
  }

  const existing = await db.query.profiles.findFirst({
    where: eq(profiles.userId, userId),
    columns: { avatarKey: true },
  });
  if (!existing) {
    throw new MediaError(404, "Profile not found.");
  }

  const key = `avatars/${userId}/${crypto.randomUUID()}.webp`;
  await putObject(key, buffer, contentType);

  if (existing.avatarKey) {
    await deleteObject(existing.avatarKey).catch(() => {
      // Best effort: an upload must not fail because deleting the old avatar failed.
    });
  }

  await db
    .update(profiles)
    .set({ avatarKey: key, updatedAt: new Date() })
    .where(eq(profiles.userId, userId));

  return { key, url: avatarUrl(key) };
}

export async function deleteAvatar(userId: string): Promise<void> {
  const db = getDb({ profiles });
  if (!db) {
    throw new MediaError(500, "Database is not available.");
  }

  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.userId, userId),
    columns: { avatarKey: true },
  });
  if (profile?.avatarKey) {
    await deleteObject(profile.avatarKey).catch(() => {
      // Best effort.
    });
    await db
      .update(profiles)
      .set({ avatarKey: null, updatedAt: new Date() })
      .where(eq(profiles.userId, userId));
  }
}

const MAX_POST_IMAGE_BYTES = 10 * 1024 * 1024;
const POST_IMAGE_MAX_WIDTH = 1600;

export async function processPostImage(file: UploadedFile): Promise<{
  buffer: Buffer;
  contentType: string;
}> {
  if (!file.buffer || file.buffer.length === 0) {
    throw new MediaError(400, "Image file is required.");
  }
  if ((file.size ?? file.buffer.length) > MAX_POST_IMAGE_BYTES) {
    throw new MediaError(400, "Image must be at most 10 MB.");
  }

  assertMagicBytes(file.buffer, file.contentType ?? null);

  let metadata: Awaited<ReturnType<InstanceType<typeof sharp>["metadata"]>>;
  try {
    metadata = await sharp(file.buffer).metadata();
  } catch {
    throw new MediaError(400, "Image file is not a valid image.");
  }
  if (!metadata.format || !VALID_FORMATS.includes(metadata.format)) {
    throw new MediaError(400, "Image must be a JPEG, PNG, or WebP image.");
  }

  let processed: Buffer;
  try {
    processed = await sharp(file.buffer)
      .resize({
        width: POST_IMAGE_MAX_WIDTH,
        withoutEnlargement: true,
        fit: "inside",
      })
      .webp({ quality: 80, effort: 4 })
      .toBuffer();
  } catch {
    throw new MediaError(400, "Failed to process image.");
  }

  return { buffer: processed, contentType: "image/webp" };
}

export interface PostImageUploadResult {
  key: string;
  url: string | null;
}

export async function uploadPostImage(
  userId: string,
  file: UploadedFile,
): Promise<PostImageUploadResult> {
  const { buffer, contentType } = await processPostImage(file);

  const client = getR2Client();
  const bucket = getR2Bucket();
  if (!client || !bucket) {
    throw new MediaError(500, "Image storage is not configured on this server.");
  }

  const key = `posts/${userId}/${crypto.randomUUID()}.webp`;
  await putObject(key, buffer, contentType);

  return { key, url: publicUrl(key) };
}

export async function deletePostImage(key: string): Promise<void> {
  await deleteObject(key).catch(() => {
    // Best effort: a delete must not fail because removing the image from
    // storage failed.
  });
}
