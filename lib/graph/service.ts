import { and, desc, eq, inArray, lt, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { follows } from "./schema";
import { profiles } from "../profiles/schema";
import { users } from "../auth/schema";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export class GraphError extends Error {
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

// Public-facing follow target. Only profile fields are exposed: never email or
// phone, which live on the users table.
export type FollowedUser = {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarKey: string | null;
  followedAt: Date;
};

function toFollowedUser(row: {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarKey: string | null;
  followedAt: Date;
}): FollowedUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    bio: row.bio,
    avatarKey: row.avatarKey,
    followedAt: row.followedAt,
  };
}

// Idempotent: following a user you already follow is a no-op and still returns
// successfully. Safe to repeat.
export async function followUser(followerId: string, followingId: string) {
  const db = getDb({ follows, users });
  if (!db) {
    throw new GraphError(500, "Database is not available.");
  }

  if (followerId === followingId) {
    throw new GraphError(400, "You cannot follow yourself.");
  }

  const target = await db.query.users.findFirst({
    where: eq(users.id, followingId),
    columns: { id: true },
  });
  if (!target) {
    throw new GraphError(404, "User not found.");
  }

  const existing = await db.query.follows.findFirst({
    where: and(
      eq(follows.followerId, followerId),
      eq(follows.followingId, followingId),
    ),
    columns: { id: true },
  });
  if (existing) {
    return { created: false };
  }

  await db.insert(follows).values({ followerId, followingId });
  return { created: true };
}

// Idempotent: unfollowing a user you do not follow is a no-op and still
// returns successfully. Safe to repeat.
export async function unfollowUser(followerId: string, followingId: string) {
  const db = getDb({ follows });
  if (!db) {
    throw new GraphError(500, "Database is not available.");
  }

  await db
    .delete(follows)
    .where(
      and(
        eq(follows.followerId, followerId),
        eq(follows.followingId, followingId),
      ),
    );

  return { removed: true };
}

export async function isFollowing(followerId: string, followingId: string) {
  const db = getDb({ follows });
  if (!db) {
    throw new GraphError(500, "Database is not available.");
  }

  const row = await db.query.follows.findFirst({
    where: and(
      eq(follows.followerId, followerId),
      eq(follows.followingId, followingId),
    ),
    columns: { id: true },
  });
  return !!row;
}

export async function getFollowers(data: {
  userId: string;
  cursor?: string | null;
  limit?: number;
}): Promise<{ users: FollowedUser[]; nextCursor: string | null }> {
  const db = getDb({ follows, profiles });
  if (!db) {
    throw new GraphError(500, "Database is not available.");
  }

  const limitRaw = Number(data.limit ?? DEFAULT_LIMIT);
  const pageLimit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(limitRaw, 1), MAX_LIMIT)
    : DEFAULT_LIMIT;

  let last: Cursor | undefined;
  let where = eq(follows.followingId, data.userId);

  if (data.cursor) {
    let parsed: Cursor;
    try {
      parsed = decodeCursor(data.cursor);
    } catch {
      throw new GraphError(400, "Invalid cursor.");
    }
    where = and(
      where,
      or(
        lt(follows.createdAt, parsed.createdAt),
        and(eq(follows.createdAt, parsed.createdAt), lt(follows.id, parsed.id))!,
      )!,
    )!;
  }

  const rows = await db
    .select({
      followsId: follows.id,
      id: profiles.userId,
      username: profiles.username,
      displayName: profiles.displayName,
      bio: profiles.bio,
      avatarKey: profiles.avatarKey,
      followedAt: follows.createdAt,
    })
    .from(follows)
    .innerJoin(profiles, eq(profiles.userId, follows.followerId))
    .where(where)
    .orderBy(desc(follows.createdAt), desc(follows.id))
    .limit(pageLimit + 1);

  const hasMore = rows.length > pageLimit;
  const page = rows.slice(0, pageLimit);

  if (hasMore) {
    last = {
      createdAt: page[page.length - 1]!.followedAt,
      id: page[page.length - 1]!.followsId,
    };
  }

  return {
    users: page.map((row) =>
      toFollowedUser({
        id: row.id,
        username: row.username,
        displayName: row.displayName,
        bio: row.bio,
        avatarKey: row.avatarKey,
        followedAt: row.followedAt,
      }),
    ),
    nextCursor: last ? encodeCursor(last) : null,
  };
}

// Returns the subset of followingIds that the follower already follows.
export async function getFollowingStatus(data: {
  followerId: string;
  followingIds: string[];
}): Promise<Set<string>> {
  const db = getDb({ follows });
  if (!db) {
    return new Set();
  }

  if (data.followingIds.length === 0) {
    return new Set();
  }

  const rows = await db
    .select({ followingId: follows.followingId })
    .from(follows)
    .where(
      and(
        eq(follows.followerId, data.followerId),
        inArray(follows.followingId, data.followingIds),
      ),
    );

  return new Set(rows.map((row) => row.followingId));
}

// Returns the list of users the given user follows, newest first.
export async function getFollowing(data: {
  userId: string;
  cursor?: string | null;
  limit?: number;
}): Promise<{ users: FollowedUser[]; nextCursor: string | null }> {
  const db = getDb({ follows, profiles });
  if (!db) {
    throw new GraphError(500, "Database is not available.");
  }

  const limitRaw = Number(data.limit ?? DEFAULT_LIMIT);
  const pageLimit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(limitRaw, 1), MAX_LIMIT)
    : DEFAULT_LIMIT;

  let last: Cursor | undefined;
  let where = eq(follows.followerId, data.userId);

  if (data.cursor) {
    let parsed: Cursor;
    try {
      parsed = decodeCursor(data.cursor);
    } catch {
      throw new GraphError(400, "Invalid cursor.");
    }
    where = and(
      where,
      or(
        lt(follows.createdAt, parsed.createdAt),
        and(eq(follows.createdAt, parsed.createdAt), lt(follows.id, parsed.id))!,
      )!,
    )!;
  }

  const rows = await db
    .select({
      followsId: follows.id,
      id: profiles.userId,
      username: profiles.username,
      displayName: profiles.displayName,
      bio: profiles.bio,
      avatarKey: profiles.avatarKey,
      followedAt: follows.createdAt,
    })
    .from(follows)
    .innerJoin(profiles, eq(profiles.userId, follows.followingId))
    .where(where)
    .orderBy(desc(follows.createdAt), desc(follows.id))
    .limit(pageLimit + 1);

  const hasMore = rows.length > pageLimit;
  const page = rows.slice(0, pageLimit);

  if (hasMore) {
    last = {
      createdAt: page[page.length - 1]!.followedAt,
      id: page[page.length - 1]!.followsId,
    };
  }

  return {
    users: page.map((row) =>
      toFollowedUser({
        id: row.id,
        username: row.username,
        displayName: row.displayName,
        bio: row.bio,
        avatarKey: row.avatarKey,
        followedAt: row.followedAt,
      }),
    ),
    nextCursor: last ? encodeCursor(last) : null,
  };
}
