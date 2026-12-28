import { eq, count } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { profiles } from "./schema";
import { posts } from "../posts/schema";
import { follows } from "../graph/schema";

export const RESERVED_USERNAMES = [
  "admin",
  "administrator",
  "root",
  "support",
  "me",
  "api",
  "www",
  "info",
  "contact",
  "help",
  "login",
  "logout",
  "signup",
  "signin",
  "register",
  "profile",
  "settings",
  "feed",
  "notifications",
  "search",
  "explore",
  "trending",
  "verify",
  "reset-password",
  "change-password",
  "health",
  "moderator",
  "stats",
  "null",
  "undefined",
  "true",
  "false",
];

export const MAX_BIO_LENGTH = 160;

export type Profile = {
  id: string;
  userId: string;
  displayName: string;
  username: string;
  bio: string | null;
  universityId: string | null;
  avatarKey: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ProfileWithCounts = {
  profile: Profile;
  counts: {
    posts: number;
    followers: number;
    following: number;
  };
};

export function validateUsername(username: string): string | null {
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    return "Username must be 3–20 characters and contain only letters, numbers, and underscores.";
  }
  const lower = username.toLowerCase();
  if (lower !== username) {
    return "Username must be lowercase.";
  }
  if (RESERVED_USERNAMES.includes(lower)) {
    return "Username is reserved.";
  }
  return null;
}

export function validateBio(bio: string | null | undefined): string | null {
  if (bio != null && bio.length > MAX_BIO_LENGTH) {
    return `Bio must be at most ${MAX_BIO_LENGTH} characters.`;
  }
  return null;
}

export async function profileExists(userId: string): Promise<boolean> {
  const db = getDb({ profiles });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const row = await db.query.profiles.findFirst({
    where: eq(profiles.userId, userId),
    columns: { id: true },
  });

  return !!row;
}

export async function getProfileByUserId(userId: string): Promise<Profile | null> {
  const db = getDb({ profiles });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const row = await db.query.profiles.findFirst({
    where: eq(profiles.userId, userId),
  });

  if (!row) return null;
  return toProfile(row);
}

export async function getProfileByUsername(
  username: string,
): Promise<ProfileWithCounts | null> {
  const db = getDb({ profiles, posts, follows });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const row = await db.query.profiles.findFirst({
    where: eq(profiles.username, username.toLowerCase()),
  });

  if (!row) return null;

  const userId = row.userId;

  const [
    postsResult,
    followersResult,
    followingResult,
  ] = await Promise.all([
    db.select({ count: count() }).from(posts).where(eq(posts.authorId, userId)),
    db
      .select({ count: count() })
      .from(follows)
      .where(eq(follows.followingId, userId)),
    db
      .select({ count: count() })
      .from(follows)
      .where(eq(follows.followerId, userId)),
  ]);

  return {
    profile: toProfile(row),
    counts: {
      posts: Number(postsResult[0]?.count ?? 0),
      followers: Number(followersResult[0]?.count ?? 0),
      following: Number(followingResult[0]?.count ?? 0),
    },
  };
}

export async function createProfile(data: {
  userId: string;
  displayName: string;
  username: string;
  bio?: string | null;
  universityId?: string | null;
}): Promise<Profile> {
  const db = getDb({ profiles });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const usernameError = validateUsername(data.username);
  if (usernameError) {
    throw new Error(usernameError);
  }

  const bioError = validateBio(data.bio ?? null);
  if (bioError) {
    throw new Error(bioError);
  }

  if ((await profileExists(data.userId))) {
    throw new Error("Profile already exists");
  }

  const [profile] = await db
    .insert(profiles)
    .values({
      userId: data.userId,
      displayName: data.displayName.trim(),
      username: data.username.toLowerCase(),
      bio: data.bio?.trim() || null,
      universityId: data.universityId || null,
    })
    .returning();

  return toProfile(profile);
}

export async function updateProfile(data: {
  userId: string;
  displayName?: string;
  username?: string;
  bio?: string | null;
  universityId?: string | null;
}): Promise<Profile> {
  const db = getDb({ profiles });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const existing = await db.query.profiles.findFirst({
    where: eq(profiles.userId, data.userId),
    columns: { id: true, userId: true },
  });

  if (!existing) {
    throw new Error("Profile not found");
  }

  if (data.username != null) {
    const usernameError = validateUsername(data.username);
    if (usernameError) {
      throw new Error(usernameError);
    }
  }

  if (data.bio != null) {
    const bioError = validateBio(data.bio);
    if (bioError) {
      throw new Error(bioError);
    }
  }

  const [profile] = await db
    .update(profiles)
    .set({
      ...(data.displayName != null && {
        displayName: data.displayName.trim(),
      }),
      ...(data.username != null && {
        username: data.username.toLowerCase(),
      }),
      ...(data.bio != null && { bio: data.bio.trim() || null }),
      ...(data.universityId != null && {
        universityId: data.universityId || null,
      }),
      updatedAt: new Date(),
    })
    .where(eq(profiles.userId, data.userId))
    .returning();

  return toProfile(profile);
}

function toProfile(row: typeof profiles.$inferSelect): Profile {
  return {
    id: row.id,
    userId: row.userId,
    displayName: row.displayName,
    username: row.username,
    bio: row.bio,
    universityId: row.universityId,
    avatarKey: row.avatarKey,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type NewProfile = typeof profiles.$inferInsert;
