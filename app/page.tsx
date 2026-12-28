import Image from "next/image";
import Link from "next/link";
import { getCurrentUser, getSessionTokenFromRequest } from "@/lib/auth/service";
import LogoutButton from "@/components/logout-button";

export default async function Home() {
  const token = await getSessionTokenFromRequest();
  const user = token ? await getCurrentUser(token) : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-16 text-center">
        <Image
          src="/brand/mundieapplogo-trimmed.png"
          alt="Mundie"
          width={160}
          height={160}
          priority
          className="h-auto w-auto max-w-[40%]"
        />

        <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">
          Your world welcomed
        </h1>
        <p className="mt-2 text-sm text-muted-foreground sm:text-base">
          Ghanaian universities first.
        </p>

        {user ? (
          <div className="mt-10 w-full space-y-4">
            <div className="rounded-lg border border-border bg-card p-6 text-card-foreground shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Account
              </p>
              <p className="mt-2 text-sm font-semibold break-all">
                {user.email ?? user.phone}
              </p>
            </div>
            <Link
              href="/compose"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors"
              style={{ minHeight: 48 }}
            >
              New post
            </Link>
            <LogoutButton />
          </div>
        ) : (
          <div className="mt-10 w-full space-y-3">
            <Link
              href="/auth/signup"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
              style={{ minHeight: 48 }}
            >
              Sign up
            </Link>
            <Link
              href="/auth/login"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
              style={{ minHeight: 48 }}
            >
              Log in
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
