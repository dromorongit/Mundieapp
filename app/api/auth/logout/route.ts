import { NextResponse } from "next/server";
import {
  getSessionTokenFromRequest,
  validateSessionToken,
  deleteSessionById,
  clearSessionCookie,
} from "@/lib/auth/service";

export async function POST() {
  const token = await getSessionTokenFromRequest();

  if (token) {
    const session = await validateSessionToken(token);
    if (session) {
      await deleteSessionById(session.session.id);
    }
  }

  return NextResponse.json({ ok: true }, {
    status: 200,
    headers: { "Set-Cookie": clearSessionCookie() },
  });
}
