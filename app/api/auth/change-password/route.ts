import { NextResponse } from "next/server";
import { requireAuth, verifyPassword, hashPassword } from "@/lib/auth/service";
import { getDb } from "@/lib/db";
import { users } from "@/lib/auth/schema";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  let user;
  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let body: { currentPassword: string; newPassword: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { currentPassword, newPassword } = body;

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { error: "Current password and new password are required" },
      { status: 400 },
    );
  }

  if (newPassword.length < 8) {
    return NextResponse.json(
      { error: "New password must be at least 8 characters" },
      { status: 400 },
    );
  }

  const db = getDb({ users });
  if (!db) {
    return NextResponse.json(
      { error: "Database not available" },
      { status: 500 },
    );
  }

  const currentUser = await db.query.users.findFirst({
    where: eq(users.id, user.id),
  });

  if (!currentUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const passwordValid = await verifyPassword(currentPassword, currentUser.passwordHash);
  if (!passwordValid) {
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 401 });
  }

  const newPasswordHash = await hashPassword(newPassword);

  await db
    .update(users)
    .set({ passwordHash: newPasswordHash, mustChangePassword: false })
    .where(eq(users.id, user.id));

  return NextResponse.json({ ok: true, message: "Password changed successfully" }, { status: 200 });
}
