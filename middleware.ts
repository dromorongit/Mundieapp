import { NextResponse, type NextRequest } from "next/server";
import { validateSessionToken } from "@/lib/auth/service";

// A user forced to change their password may only use these endpoints.
const ALLOWED_WITHOUT_PASSWORD_CHANGE = [
  "/api/auth/change-password",
  "/api/auth/logout",
  "/api/auth/me",
];

export const runtime = "nodejs";

export const config = {
  matcher: ["/api/:path*"],
};

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const token =
    request.headers.get("authorization")?.replace(/^Bearer\s+/, "") ??
    request.cookies.get("mundie_session")?.value ??
    null;

  if (!token) {
    return NextResponse.next();
  }

  let user;
  try {
    const result = await validateSessionToken(token);
    user = result?.user ?? null;
  } catch {
    return NextResponse.next();
  }

  if (!user) {
    return NextResponse.next();
  }

  if (
    user.mustChangePassword &&
    !ALLOWED_WITHOUT_PASSWORD_CHANGE.includes(pathname)
  ) {
    return NextResponse.json(
      { error: "You must change your password before continuing" },
      { status: 403 },
    );
  }

  return NextResponse.next();
}
