import crypto from "crypto";
import argon2 from "argon2";
import { and, eq, gte } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb } from "@/lib/db";
import { users, sessions, rateLimits } from "./schema";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const COOKIE_NAME = "mundie_session";

// Rate limits: strict per account, looser per IP (students share campus networks).
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  const cleaned = phone.replace(/[\s\u200B\-]+/g, "");

  if (cleaned.startsWith("+233")) return cleaned;
  if (cleaned.startsWith("233")) return `+${cleaned}`;
  if (cleaned.startsWith("0")) return `+233${cleaned.slice(1)}`;
  return `+233${cleaned}`;
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

// Session tokens are hashed with SHA-256. Argon2 is for passwords; session
// tokens are high-entropy random values, so a fast deterministic hash is
// correct here and lets us look up a session by its token hash.
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createUser(data: {
  email?: string | null;
  phone?: string | null;
  password: string;
}) {
  const db = getDb({ users, sessions, rateLimits });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const normalizedEmail = data.email ? normalizeEmail(data.email) : null;
  const normalizedPhone = data.phone ? normalizePhone(data.phone) : null;

  if (!normalizedEmail && !normalizedPhone) {
    throw new Error("Email or phone is required");
  }

  const passwordHash = await hashPassword(data.password);

  const [user] = await db
    .insert(users)
    .values({
      email: normalizedEmail,
      phone: normalizedPhone,
      passwordHash,
    })
    .returning();

  return user;
}

export async function findUserByEmail(email: string) {
  const db = getDb({ users, sessions, rateLimits });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  return db.query.users.findFirst({
    where: eq(users.email, normalizeEmail(email)),
  });
}

export async function findUserByPhone(phone: string) {
  const db = getDb({ users, sessions, rateLimits });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  return db.query.users.findFirst({
    where: eq(users.phone, normalizePhone(phone)),
  });
}

export async function findUserByEmailOrPhone(emailOrPhone: string) {
  const normalized = emailOrPhone.trim();
  const maybeEmail = normalized.includes("@") ? normalizeEmail(normalized) : null;
  const maybePhone = !maybeEmail ? normalizePhone(normalized) : null;

  const db = getDb({ users, sessions, rateLimits });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  if (maybeEmail) {
    const user = await db.query.users.findFirst({
      where: eq(users.email, maybeEmail),
    });
    if (user) return user;
  }
  if (maybePhone) {
    return db.query.users.findFirst({
      where: eq(users.phone, maybePhone),
    });
  }
  return null;
}

export async function createSession(data: {
  userId: string;
  expiresAt?: Date;
}) {
  const db = getDb({ users, sessions, rateLimits });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = data.expiresAt ?? new Date(Date.now() + SESSION_TTL_MS);

  const [session] = await db
    .insert(sessions)
    .values({
      tokenHash,
      userId: data.userId,
      expiresAt,
    })
    .returning();

  return { session, token };
}

export async function validateSessionToken(token: string) {
  const db = getDb({ users, sessions, rateLimits });
  if (!db) {
    return null;
  }

  const tokenHash = hashToken(token);

  const session = await db.query.sessions.findFirst({
    where: eq(sessions.tokenHash, tokenHash),
  });

  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await deleteSessionById(session.id);
    return null;
  }

  const user = await db.query.users.findFirst({
    where: eq(users.id, session.userId),
  });
  if (!user) return null;

  return {
    session,
    user,
  };
}

export async function deleteSessionById(id: string) {
  const db = getDb({ users, sessions, rateLimits });
  if (!db) return;
  await db.delete(sessions).where(eq(sessions.id, id));
}

export async function getCurrentUser(token: string) {
  const result = await validateSessionToken(token);
  return result?.user ?? null;
}

export async function deleteSessionsForUser(userId: string) {
  const db = getDb({ users, sessions, rateLimits });
  if (!db) return;
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function resetUserPassword(userId: string) {
  const db = getDb({ users, sessions, rateLimits });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const tempPassword = crypto.randomBytes(6).toString("hex");
  const passwordHash = await hashPassword(tempPassword);

  const [user] = await db
    .update(users)
    .set({ passwordHash, mustChangePassword: true })
    .where(eq(users.id, userId))
    .returning();

  await deleteSessionsForUser(userId);

  return { user, tempPassword };
}

export async function setUserRole(userId: string, role: string) {
  const db = getDb({ users, sessions, rateLimits });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const [user] = await db
    .update(users)
    .set({ role })
    .where(eq(users.id, userId))
    .returning();

  return user;
}

export async function makeAdmin(identifier: string) {
  const user = await findUserByEmailOrPhone(identifier);
  if (!user) return null;
  return setUserRole(user.id, "admin");
}

export async function requireAuth() {
  const token = await getSessionTokenFromRequest();
  if (!token) {
    throw new Error("Not authenticated");
  }

  const result = await validateSessionToken(token);
  if (!result) {
    throw new Error("Not authenticated");
  }

  return result.user;
}

export async function requireAdmin() {
  const user = await requireAuth();
  if (user.role !== "admin") {
    throw new Error("Forbidden: admin required");
  }

  return user;
}

export function getWindowStart(windowMs: number): Date {
  return new Date(Math.floor(Date.now() / windowMs) * windowMs);
}

export async function checkRateLimit(key: string, action: string, limit: number) {
  const db = getDb({ users, sessions, rateLimits });
  if (!db) {
    return { allowed: true, remaining: limit };
  }

  const windowStart = getWindowStart(RATE_LIMIT_WINDOW_MS);

  const existing = await db.query.rateLimits.findFirst({
    where: and(
      eq(rateLimits.key, key),
      eq(rateLimits.action, action),
      gte(rateLimits.windowStart, windowStart),
    ),
  });

  const count = existing?.count ?? 0;

  if (count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  if (existing) {
    await db
      .update(rateLimits)
      .set({ count: count + 1, updatedAt: new Date() })
      .where(eq(rateLimits.id, existing.id));
  } else {
    // No row in the current window. A row may still exist from an expired
    // window (unique on (key, action)), so upsert instead of blindly
    // inserting to avoid a duplicate-key violation.
    await db
      .insert(rateLimits)
      .values({ key, action, count: 1, windowStart })
      .onConflictDoUpdate({
        target: [rateLimits.key, rateLimits.action],
        set: { count: 1, windowStart, updatedAt: new Date() },
      });
  }

  return { allowed: true, remaining: limit - count - 1 };
}

export function isEmailVerificationEnabled(): boolean {
  return process.env.ENABLE_EMAIL_VERIFICATION === "true";
}

export function isPhoneVerificationEnabled(): boolean {
  return process.env.ENABLE_PHONE_VERIFICATION === "true";
}

export function getCookieName(): string {
  return COOKIE_NAME;
}

export async function getSessionTokenFromRequest(): Promise<string | null> {
  const h = await headers();
  const auth = h.get("authorization");
  if (auth && auth.startsWith("Bearer ")) {
    return auth.slice(7);
  }
  const cookie = h.get("cookie");
  if (cookie) {
    const match = cookie.match(new RegExp(`(?:^|; )${getCookieName()}=([^;]+)`));
    if (match) return match[1];
  }
  return null;
}

export function setSessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? " Secure" : "";
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toUTCString();
  return `${getCookieName()}=${token}; Path=/; HttpOnly; SameSite=Lax${secure}; Expires=${expires}`;
}

export function clearSessionCookie(): string {
  const secure = process.env.NODE_ENV === "production" ? " Secure" : "";
  return `${getCookieName()}=; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=0`;
}

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;
