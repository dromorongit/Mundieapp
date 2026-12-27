"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import BrandHeader from "@/components/brand-header";

export default function LoginPage() {
  const [emailOrPhone, setEmailOrPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailOrPhone,
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }

      if (data.token) {
        document.cookie = `mundie_session=${data.token}; path=/; max-age=604800`;
      }

      if (data.user.mustChangePassword) {
        router.push("/auth/change-password");
      } else {
        router.push("/");
      }
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-input bg-background px-4 py-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-70";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto mt-10 sm:mt-20 max-w-sm px-4 sm:px-6 lg:px-8">
        <BrandHeader />
        <div className="mt-2 flex flex-col items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Log in</h1>
          <p className="text-sm text-muted-foreground">
            Welcome back to Mundie.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-8 space-y-4"
          noValidate
        >
          <div className="space-y-2">
            <label htmlFor="emailOrPhone" className="text-sm font-medium">
              Email or phone
            </label>
            <input
              id="emailOrPhone"
              type="text"
              autoComplete="username"
              required
              placeholder="you@example.com or +233 XX XXX XXXX"
              value={emailOrPhone}
              onChange={(e) => setEmailOrPhone(e.target.value)}
              className={inputClass}
              style={{ minHeight: 48 }}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              style={{ minHeight: 48 }}
            />
          </div>

          {error && (
            <p className="text-sm text-destructive text-center">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-transparent bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
            style={{ minHeight: 48 }}
          >
            {loading ? "Signing in..." : "Log in"}
          </button>
        </form>

        <p className="mt-8 text-sm text-center text-muted-foreground">
          Do not have an account?{" "}
          <a
            href="/auth/signup"
            className="font-medium text-primary hover:underline"
          >
            Create account
          </a>
        </p>
      </div>
    </div>
  );
}
