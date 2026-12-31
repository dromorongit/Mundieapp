"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Plus, User } from "lucide-react";
import { cn } from "@/lib/utils";

interface BottomNavProps {
  profileHref: string;
}

export default function BottomNav({ profileHref }: BottomNavProps) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const isProfile = pathname === profileHref || pathname.startsWith("/u/");

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-20 w-full border-t border-border bg-background/95 backdrop-blur backdrop-blur-lg pb-[max(10px,env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between px-3 py-2">
        <Link
          href="/"
          className={cn(
            "flex flex-col items-center gap-1 text-xs transition-colors",
            isHome ? "text-primary" : "text-muted-foreground",
          )}
        >
          <Home className="h-5 w-5" />
          <span>Home</span>
        </Link>
        <div className="flex-1 flex items-center justify-center">
          <Link
            href="/compose"
            className="flex items-center justify-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors"
            style={{ minHeight: 36 }}
          >
            <Plus className="h-4 w-4" />
            <span>New post</span>
          </Link>
        </div>
        <Link
          href={profileHref}
          className={cn(
            "flex flex-col items-center gap-1 text-xs transition-colors",
            isProfile ? "text-primary" : "text-muted-foreground",
          )}
        >
          <User className="h-5 w-5" />
          <span>Profile</span>
        </Link>
      </div>
    </div>
  );
}
