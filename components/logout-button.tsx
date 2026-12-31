"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";

type LogoutButtonProps = {
  className?: string;
};

export default function LogoutButton({ className }: LogoutButtonProps) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleLogout() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setLoading(false);
      router.push("/");
      router.refresh();
    }
  }

  return (
    <button
      type="button"
      aria-label="Log out"
      onClick={handleLogout}
      disabled={loading}
      className={cn(
        "flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium shadow-sm disabled:opacity-70 disabled:cursor-not-allowed transition-colors",
        "border border-input bg-background text-foreground hover:bg-accent",
        className,
      )}
      style={{ minHeight: 44 }}
    >
      {loading ? "Logging out..." : "Log out"}
    </button>
  );
}
