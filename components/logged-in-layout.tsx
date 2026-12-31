"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import BottomNav from "@/components/bottom-nav";

interface LoggedInLayoutProps {
  children: React.ReactNode;
  showBack?: boolean;
  headerTabs?: React.ReactNode;
}

export default function LoggedInLayout({
  children,
  showBack = true,
  headerTabs,
}: LoggedInLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [profileHref, setProfileHref] = useState("/");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/profiles/me", {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          if (data.profile?.username && !cancelled) {
            setProfileHref(`/u/${data.profile.username}`);
          }
        }
      } catch {
        // Keep the profile link pointing home if lookup fails.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleBack = useCallback(() => {
    router.push("/");
  }, [router]);

  const isInner = showBack && pathname !== "/";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Sticky header: back button (inner pages), logo + name. */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur backdrop-blur-lg">
        <div className="flex items-center gap-2 px-3 py-3">
          {isInner && (
            <button
              type="button"
              onClick={handleBack}
              aria-label="Back"
              className="rounded-lg p-2 text-muted-foreground hover:bg-accent transition-colors"
              style={{ minHeight: 44 }}
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <Link
            href="/"
            className="flex items-center gap-2"
            title="Mundie"
          >
            <Image
              src="/brand/mundieapplogo-trimmed.png"
              alt="Mundie"
              width={32}
              height={32}
              priority
              className="h-8 w-8"
            />
            <span className="font-semibold tracking-tight text-foreground">
              Mundie
            </span>
          </Link>
        </div>
        {headerTabs && <div className="border-b border-border">{headerTabs}</div>}
      </header>

      {/* Top nav on desktop replaces the mobile bottom nav. */}
      <nav className="hidden md:flex items-center justify-between border-b border-border bg-background/80 backdrop-blur backdrop-blur-lg px-4 py-3 z-30 sticky top-0">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold tracking-tight text-foreground"
            title="Mundie"
          >
            <Image
              src="/brand/mundieapplogo-trimmed.png"
              alt="Mundie"
              width={24}
              height={24}
              priority
              className="h-6 w-6"
            />
            <span>Mundie</span>
          </Link>
        </div>
        <div className="flex items-center gap-1">
          <Link
            href="/"
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              pathname === "/"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            Home
          </Link>
          <Link
            href="/compose"
            className="rounded-lg px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors"
            style={{ minHeight: 32 }}
          >
            New post
          </Link>
          <Link
            href={profileHref}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              pathname === profileHref || pathname.startsWith("/u/")
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            Profile
          </Link>
        </div>
      </nav>

      <main
        className="flex-1 overflow-y-auto pt-[env(safe-area-inset-top)] pb-[max(88px,env(safe-area-inset-bottom))]"
      >
        {children}
      </main>

      {/* Mobile bottom nav: Home, New post, Profile. */}
      <BottomNav profileHref={profileHref} />
    </div>
  );
}
