import { NextResponse } from "next/server";
import { headers } from "next/headers";
import {
  validateSessionToken,
  getSessionTokenFromRequest,
} from "@/lib/auth/service";

export async function GET() {
  const h = await headers();
  let token = h.get("authorization")?.replace(/^Bearer\s+/, "") ?? null;

  if (!token) {
    token = await getSessionTokenFromRequest();
  }

  if (!token) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const result = await validateSessionToken(token);
  if (!result) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      id: result.user.id,
      email: result.user.email,
      phone: result.user.phone,
      role: result.user.role,
    },
  });
}
