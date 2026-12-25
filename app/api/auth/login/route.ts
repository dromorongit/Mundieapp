import { NextResponse } from "next/server";
import { headers } from "next/headers";
import {
  findUserByEmailOrPhone,
  verifyPassword,
  createSession,
  setSessionCookie,
  checkRateLimit,
} from "@/lib/auth/service";

async function getClientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const realIp = h.get("x-real-ip");
  if (forwarded) return forwarded.split(",")[0].trim();
  if (realIp) return realIp;
  return "unknown";
}

export async function POST(req: Request) {
  const ip = await getClientIp();
  const ipKey = `ip:${ip}`;

  const ipLimit = await checkRateLimit(ipKey, "login", 20);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429 },
    );
  }

  let body: { emailOrPhone: string; password: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { emailOrPhone, password } = body;

  if (!emailOrPhone || !password) {
    return NextResponse.json(
      { error: "Email/phone and password are required" },
      { status: 400 },
    );
  }

  const normalized = emailOrPhone.trim();
  const accountKey = `account:${normalized.includes("@") ? "email" : "phone"}:${normalized}`;

  const accountLimit = await checkRateLimit(accountKey, "login", 5);
  if (!accountLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429 },
    );
  }

  const user = await findUserByEmailOrPhone(normalized);
  if (!user) {
    return NextResponse.json(
      { error: "Invalid email/phone or password" },
      { status: 401 },
    );
  }

  const passwordValid = await verifyPassword(password, user.passwordHash);
  if (!passwordValid) {
    return NextResponse.json(
      { error: "Invalid email/phone or password" },
      { status: 401 },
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
        mustChangePassword: user.mustChangePassword,
      },
      token,
    },
    {
      status: 200,
      headers: { "Set-Cookie": setSessionCookie(token) },
    },
  );
}
