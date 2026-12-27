"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LogoutButton() {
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
      onClick={handleLogout}
      disabled={loading}
      className="w-full flex items-center justify-center gap-2 rounded-lg bg-brand-blue px-4 py-3 text-sm font-medium text-brand-blue-foreground shadow-sm hover:opacity-90 transition-opacity disabled:opacity-70 disabled:cursor-not-allowed"
      style={{ minHeight: 48 }}
    >
      {loading ? "Logging out..." : "Log out"}
    </button>
  );
}
