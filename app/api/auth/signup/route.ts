import { NextResponse } from "next/server";
import { headers } from "next/headers";
import {
  createUser,
  findUserByEmail,
  findUserByPhone,
  createSession,
  setSessionCookie,
  checkRateLimit,
  normalizePhone,
  normalizeEmail,
} from "@/lib/auth/service";

async function getClientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const realIp = h.get("x-real-ip");
  if (forwarded) return forwarded.split(",")[0].trim();
  if (realIp) return realIp;
  return "unknown";
}

function getAccountKey(email?: string | null, phone?: string | null): string {
  if (email) return `account:email:${normalizeEmail(email)}`;
  if (phone) return `account:phone:${normalizePhone(phone)}`;
  return "account:unknown";
}

export async function POST(req: Request) {
  const ip = await getClientIp();
  const ipKey = `ip:${ip}`;

  const ipLimit = await checkRateLimit(ipKey, "signup", 20);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429 },
    );
  }

  let body: { email?: string; phone?: string; password: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { email, phone, password } = body;

  if (!email && !phone) {
    return NextResponse.json(
      { error: "Email or phone is required" },
      { status: 400 },
    );
  }
  if (!password || password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters" },
      { status: 400 },
    );
  }

  const normalizedEmail = email ? normalizeEmail(email) : null;
  const normalizedPhone = phone ? normalizePhone(phone) : null;

  const accountKey = getAccountKey(normalizedEmail, normalizedPhone);
  const accountLimit = await checkRateLimit(accountKey, "signup", 5);
  if (!accountLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429 },
    );
  }

  if (normalizedEmail) {
    const existing = await findUserByEmail(normalizedEmail);
    if (existing) {
      return NextResponse.json(
        { error: "User already exists with this email" },
        { status: 409 },
      );
    }
  }
  if (normalizedPhone) {
    const existing = await findUserByPhone(normalizedPhone);
    if (existing) {
      return NextResponse.json(
        { error: "User already exists with this phone" },
        { status: 409 },
      );
    }
  }

  let user;
  try {
    user = await createUser({
      email: normalizedEmail,
      phone: normalizedPhone,
      password,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Signup failed" },
      { status: 500 },
    );
  }

  let token = "";
  try {
    const { token: sessionToken } = await createSession({
      userId: user.id,
    });
    token = sessionToken;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Session creation failed" },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
      token,
    },
    {
      status: 201,
      headers: { "Set-Cookie": setSessionCookie(token) },
    },
  );
}
