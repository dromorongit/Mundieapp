import { NextResponse, type NextRequest } from "next/server";
import { validateSessionToken } from "@/lib/auth/service";
import { profileExists } from "@/lib/profiles/service";

// A user forced to change their password may only use these API endpoints.
const ALLOWED_WITHOUT_PASSWORD_CHANGE = [
  "/api/auth/change-password",
  "/api/auth/logout",
  "/api/auth/me",
];

// Logged-in users without a profile are always sent to onboarding first.
const PROTECTED_PAGE_PREFIXES = ["/u/", "/profile/edit", "/onboarding", "/compose"];

export const runtime = "nodejs";

export const config = {
  matcher: [
    "/api/:path*",
    // Page routes: cover everything except static assets and brand images.
    "/((?!_next|favicon.ico|brand).*)",
  ],
};

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const token =
    request.headers.get("authorization")?.replace(/^Bearer\s+/, "") ??
    request.cookies.get("mundie_session")?.value ??
    null;

  // API routes: enforce must-change-password rule only.
  if (pathname.startsWith("/api/")) {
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

  // Page routes.
  if (!token) {
    if (
      PROTECTED_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix))
    ) {
      return NextResponse.redirect(new URL("/auth/login", request.url));
    }
    return NextResponse.next();
  }

  let user;
  try {
    const result = await validateSessionToken(token);
    user = result?.user ?? null;
  } catch {
    user = null;
  }

  if (!user) {
    if (
      PROTECTED_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix))
    ) {
      return NextResponse.redirect(new URL("/auth/login", request.url));
    }
    return NextResponse.next();
  }

  if (pathname === "/onboarding") {
    return NextResponse.next();
  }

  const hasProfile = await profileExists(user.id);
  if (!hasProfile) {
    return NextResponse.redirect(new URL("/onboarding", request.url));
  }

  return NextResponse.next();
}
