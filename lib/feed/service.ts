import { and, desc, eq, inArray, lt, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { posts } from "../posts/schema";
import { media } from "../media/schema";
import { profiles } from "../profiles/schema";
import { follows } from "../graph/schema";
import type { Post } from "../posts/service";
import { avatarUrl } from "../media/r2";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

export class FeedError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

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

function pageLimit(limit?: number): number {
  const limitRaw = Number(limit ?? DEFAULT_LIMIT);
  return Number.isFinite(limitRaw)
    ? Math.min(Math.max(limitRaw, 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
}

function cursorWhere(
  postsTable: typeof posts,
  cursor: Cursor,
): ReturnType<typeof or> {
  return or(
    lt(postsTable.createdAt, cursor.createdAt),
    and(eq(postsTable.createdAt, cursor.createdAt), lt(postsTable.id, cursor.id))!,
  )!;
}

async function fetchMediaPage(
  db: ReturnType<typeof getDb>,
  page: { id: string }[],
): Promise<Map<string, (typeof media.$inferSelect)>> {
  if (page.length === 0) return new Map();
  const mediaRows = await db
    .select()
    .from(media)
    .where(inArray(media.postId, page.map((row) => row.id)));
  return new Map(
    mediaRows.map((row: (typeof media.$inferSelect)) => [row.postId, row]),
  );
}

function toPostPage(
  page: typeof posts.$inferSelect[],
  mediaByPost: Map<string, (typeof media.$inferSelect)>,
): Post[] {
  return page.map((row) => {
    const mediaRow = mediaByPost.get(row.id);
    return {
      id: row.id,
      authorId: row.authorId,
      content: row.content,
      media: mediaRow
        ? {
            key: mediaRow.key,
            url: mediaRow.url,
            kind: mediaRow.kind,
            width: mediaRow.width ?? null,
            height: mediaRow.height ?? null,
          }
        : null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  });
}

export type FeedAuthor = {
  displayName: string;
  username: string;
  avatarUrl: string | null;
};

export type FeedPost = Post & {
  author: FeedAuthor | null;
};

async function attachAuthors(
  db: ReturnType<typeof getDb>,
  page: typeof posts.$inferSelect[],
): Promise<Map<string, FeedAuthor>> {
  if (!db || page.length === 0) return new Map();
  const authorIds = [...new Set(page.map((post) => post.authorId))];
  const rows = await db
    .select({
      userId: profiles.userId,
      displayName: profiles.displayName,
      username: profiles.username,
      avatarKey: profiles.avatarKey,
    })
    .from(profiles)
    .where(inArray(profiles.userId, authorIds));
  const byUser = new Map<string, FeedAuthor>(
    rows.map((row: typeof profiles.$inferSelect) => [
      row.userId,
      {
        displayName: row.displayName,
        username: row.username,
        avatarUrl: row.avatarKey ? avatarUrl(row.avatarKey) : null,
      },
    ]),
  );
  return byUser;
}

export async function listFollowingFeed(data: {
  viewerId: string;
  cursor?: string | null;
  limit?: number;
}): Promise<{ posts: FeedPost[]; nextCursor: string | null }> {
  const db = getDb({ posts, media, follows, profiles });
  if (!db) {
    throw new FeedError(500, "Database is not available.");
  }

  const limit = pageLimit(data.limit);

  const followingRows = await db
    .select({ followingId: follows.followingId })
    .from(follows)
    .where(eq(follows.followerId, data.viewerId));
  const authorIds = new Set<string>([data.viewerId]);
  for (const row of followingRows) {
    authorIds.add(row.followingId);
  }

  let last: Cursor | undefined;
  let where = inArray(posts.authorId, Array.from(authorIds));

  if (data.cursor) {
    let cursor: Cursor;
    try {
      cursor = decodeCursor(data.cursor);
    } catch {
      throw new FeedError(400, "Invalid cursor.");
    }
    where = and(where, cursorWhere(posts, cursor))!;
  }

  const rows = await db
    .select()
    .from(posts)
    .where(where)
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);

  const mediaByPost = await fetchMediaPage(db, page);
  const byUser = await attachAuthors(db, page);

  if (hasMore) {
    last = {
      createdAt: page[page.length - 1]!.createdAt,
      id: page[page.length - 1]!.id,
    };
  }

  return {
    posts: toPostPage(page, mediaByPost).map((post) => ({
      ...post,
      author: byUser.get(post.authorId) ?? null,
    })),
    nextCursor: last ? encodeCursor(last) : null,
  };
}

export async function listCampusFeed(data: {
  viewerId: string;
  cursor?: string | null;
  limit?: number;
}): Promise<{ posts: FeedPost[]; nextCursor: string | null }> {
  const db = getDb({ posts, media, profiles, follows });
  if (!db) {
    throw new FeedError(500, "Database is not available.");
  }

  const limit = pageLimit(data.limit);

  const viewerProfile = await db.query.profiles.findFirst({
    where: eq(profiles.userId, data.viewerId),
    columns: { universityId: true },
  });
  const universityId = viewerProfile?.universityId ?? null;
  if (!universityId) {
    return { posts: [], nextCursor: null };
  }

  let last: Cursor | undefined;
  let where = eq(profiles.universityId, universityId);

  if (data.cursor) {
    let cursor: Cursor;
    try {
      cursor = decodeCursor(data.cursor);
    } catch {
      throw new FeedError(400, "Invalid cursor.");
    }
    where = and(where, cursorWhere(posts, cursor))!;
  }

  const rows = await db
    .select({
      id: posts.id,
      authorId: posts.authorId,
      content: posts.content,
      createdAt: posts.createdAt,
      updatedAt: posts.updatedAt,
    })
    .from(posts)
    .innerJoin(profiles, eq(profiles.userId, posts.authorId))
    .where(where)
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);

  const mediaByPost = await fetchMediaPage(db, page);
  const byUser = await attachAuthors(db, page);

  if (hasMore) {
    last = {
      createdAt: page[page.length - 1]!.createdAt,
      id: page[page.length - 1]!.id,
    };
  }

  return {
    posts: toPostPage(page, mediaByPost).map((post) => ({
      ...post,
      author: byUser.get(post.authorId) ?? null,
    })),
    nextCursor: last ? encodeCursor(last) : null,
  };
}

export async function listAllFeed(data: {
  viewerId: string;
  cursor?: string | null;
  limit?: number;
}): Promise<{ posts: FeedPost[]; nextCursor: string | null }> {
  const db = getDb({ posts, media, profiles });
  if (!db) {
    throw new FeedError(500, "Database is not available.");
  }

  const limit = pageLimit(data.limit);

  let last: Cursor | undefined;
  let where: ReturnType<typeof or> | undefined;

  if (data.cursor) {
    let cursor: Cursor;
    try {
      cursor = decodeCursor(data.cursor);
    } catch {
      throw new FeedError(400, "Invalid cursor.");
    }
    where = cursorWhere(posts, cursor);
  }

  const baseQuery = db
    .select()
    .from(posts)
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(limit + 1);

  const rows = where ? await baseQuery.where(where) : await baseQuery;

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);

  const mediaByPost = await fetchMediaPage(db, page);
  const byUser = await attachAuthors(db, page);

  if (hasMore) {
    last = {
      createdAt: page[page.length - 1]!.createdAt,
      id: page[page.length - 1]!.id,
    };
  }

  return {
    posts: toPostPage(page, mediaByPost).map((post) => ({
      ...post,
      author: byUser.get(post.authorId) ?? null,
    })),
    nextCursor: last ? encodeCursor(last) : null,
  };
}
