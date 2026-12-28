import { and, desc, eq, inArray, lt, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { posts } from "./schema";
import { media } from "../media/schema";
import { MediaError, deletePostImage, uploadPostImage } from "../media/service";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export class PostError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type UploadedFile = {
  buffer: Buffer;
  contentType?: string | null;
  size?: number | null;
  name?: string | null;
};

export type PostMedia = {
  key: string;
  url: string | null;
  kind: string;
  width: number | null;
  height: number | null;
};

export type Post = {
  id: string;
  authorId: string;
  content: string | null;
  media: PostMedia | null;
  createdAt: Date;
  updatedAt: Date;
};

type Cursor = { createdAt: Date; id: string };

function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

function decodeCursor(cursor: string): Cursor {
  const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString());
  return {
    createdAt: new Date(parsed.createdAt),
    id: parsed.id,
  };
}

function toPost(
  post: typeof posts.$inferSelect,
  mediaRow: {
    key: string;
    url: string | null;
    kind: string;
    width: number | null;
    height: number | null;
  } | null,
): Post {
  return {
    id: post.id,
    authorId: post.authorId,
    content: post.content,
    media: mediaRow
      ? {
          key: mediaRow.key,
          url: mediaRow.url,
          kind: mediaRow.kind,
          width: mediaRow.width ?? null,
          height: mediaRow.height ?? null,
        }
      : null,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}

export async function createPost(data: {
  authorId: string;
  content: string | null;
  imageFile: UploadedFile | null;
  uploadImage?: (
    userId: string,
    file: UploadedFile,
  ) => Promise<{ key: string; url: string | null; width: number; height: number }>;
}): Promise<Post> {
  const db = getDb({ posts, media });
  if (!db) {
    throw new PostError(500, "Database is not available.");
  }

  const content = data.content?.trim() ?? null;
  if (content != null && content.length > 500) {
    throw new PostError(400, "Post text must be at most 500 characters.");
  }
  if (!content && !data.imageFile) {
    throw new PostError(400, "A post must have text, an image, or both.");
  }

  let uploaded: {
    key: string;
    url: string | null;
    width: number;
    height: number;
  } | null = null;
  if (data.imageFile) {
    const uploader = data.uploadImage ?? uploadPostImage;
    try {
      uploaded = await uploader(data.authorId, data.imageFile);
    } catch (error) {
      if (error instanceof MediaError) {
        throw new PostError(error.status, error.message);
      }
      throw new PostError(500, "Failed to upload image.");
    }
  }

  const [post] = await db
    .insert(posts)
    .values({ authorId: data.authorId, content })
    .returning();

  if (uploaded) {
    try {
      await db.insert(media).values({
        postId: post.id,
        kind: "image",
        key: uploaded.key,
        url: uploaded.url,
        width: uploaded.width,
        height: uploaded.height,
      });
    } catch (error) {
      // Don't leave an orphaned image in storage if the media row
      // cannot be saved.
      await deletePostImage(uploaded.key).catch(() => {
        // Best effort.
      });
      throw error;
    }
  }

  return toPost(post, uploaded ? { ...uploaded, kind: "image" } : null);
}

export async function getPost(id: string): Promise<Post | null> {
  const db = getDb({ posts, media });
  if (!db) {
    throw new PostError(500, "Database is not available.");
  }

  const post = await db.query.posts.findFirst({
    where: eq(posts.id, id),
  });
  if (!post) return null;

  const mediaRow = await db.query.media.findFirst({
    where: eq(media.postId, post.id),
  });

  return toPost(post, mediaRow ?? null);
}

export async function listPostsByUser(data: {
  userId: string;
  cursor?: string | null;
  limit?: number;
}): Promise<{ posts: Post[]; nextCursor: string | null }> {
  const db = getDb({ posts, media });
  if (!db) {
    throw new PostError(500, "Database is not available.");
  }

  const limitRaw = Number(data.limit ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(limitRaw, 1), MAX_LIMIT)
    : DEFAULT_LIMIT;

  const baseWhere = eq(posts.authorId, data.userId);
  let last: Cursor | undefined;
  let where = baseWhere;

  if (data.cursor) {
    let cursor: Cursor;
    try {
      cursor = decodeCursor(data.cursor);
    } catch {
      throw new PostError(400, "Invalid cursor.");
    }
    where = and(
      baseWhere,
      or(
        lt(posts.createdAt, cursor.createdAt),
        and(eq(posts.createdAt, cursor.createdAt), lt(posts.id, cursor.id))!,
      )!,
    )!;
  }

  const rows = await db
    .select()
    .from(posts)
    .where(where)
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);

  const mediaRows =
    page.length > 0
      ? await db
          .select()
          .from(media)
          .where(inArray(media.postId, page.map((row) => row.id)))
      : [];
  const mediaByPost = new Map(mediaRows.map((row) => [row.postId, row]));

  if (hasMore) {
    last = { createdAt: page[page.length - 1]!.createdAt, id: page[page.length - 1]!.id };
  }

  return {
    posts: page.map((row) => toPost(row, mediaByPost.get(row.id) ?? null)),
    nextCursor: last ? encodeCursor(last) : null,
  };
}

export async function deletePost(id: string, userId: string): Promise<void> {
  const db = getDb({ posts, media });
  if (!db) {
    throw new PostError(500, "Database is not available.");
  }

  const post = await db.query.posts.findFirst({
    where: eq(posts.id, id),
    columns: { id: true, authorId: true },
  });
  if (!post) {
    throw new PostError(404, "Post not found.");
  }
  if (post.authorId !== userId) {
    throw new PostError(403, "You can only delete your own posts.");
  }

  const mediaRow = await db.query.media.findFirst({
    where: eq(media.postId, id),
    columns: { key: true },
  });

  await db.delete(posts).where(eq(posts.id, id));

  if (mediaRow?.key) {
    await deletePostImage(mediaRow.key);
  }
}
