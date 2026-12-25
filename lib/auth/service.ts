import argon2 from "argon2";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users, sessions } from "./schema";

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

export async function createUser(data: {
  email?: string | null;
  phone: string;
  password: string;
}) {
  const db = getDb({ users, sessions });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const normalizedEmail = data.email ? normalizeEmail(data.email) : null;
  const normalizedPhone = normalizePhone(data.phone);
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
  const db = getDb({ users, sessions });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  return db.query.users.findFirst({
    where: eq(users.email, normalizeEmail(email)),
  });
}

export async function findUserByPhone(phone: string) {
  const db = getDb({ users, sessions });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  return db.query.users.findFirst({
    where: eq(users.phone, normalizePhone(phone)),
  });
}

export async function createSession(data: {
  userId: string;
  expiresAt: Date;
}) {
  const db = getDb({ users, sessions });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  const [session] = await db
    .insert(sessions)
    .values({
      id: crypto.randomUUID(),
      userId: data.userId,
      expiresAt: data.expiresAt,
    })
    .returning();

  return session;
}

export async function findSessionById(id: string) {
  const db = getDb({ users, sessions });
  if (!db) {
    throw new Error("Database not available: DATABASE_URL is not set");
  }

  return db.query.sessions.findFirst({
    where: eq(sessions.id, id),
    with: {
      user: true,
    },
  });
}

export function isEmailVerificationEnabled(): boolean {
  return process.env.ENABLE_EMAIL_VERIFICATION === "true";
}

export function isPhoneVerificationEnabled(): boolean {
  return process.env.ENABLE_PHONE_VERIFICATION === "true";
}

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;
