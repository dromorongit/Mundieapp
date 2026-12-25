"use client";

import { useState } from "react";

export default function ResetPasswordForm() {
  const [identifier, setIdentifier] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showing, setShowing] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/admin/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailOrPhone: identifier }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Reset failed");
        return;
      }

      setTempPassword(data.tempPassword);
      setShowing(true);
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="identifier" className="text-sm font-medium">
          User email or phone
        </label>
        <input
          id="identifier"
          type="text"
          autoComplete="off"
          required
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          className="w-full rounded-lg border border-input bg-background px-4 py-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          style={{ minHeight: 48 }}
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full flex items-center justify-center gap-2 rounded-lg border border-transparent bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
        style={{ minHeight: 48 }}
      >
        {loading ? "Resetting..." : "Reset password"}
      </button>

      {showing && tempPassword && (
        <div className="rounded-lg border border-background bg-card p-4 text-card-foreground shadow-sm">
          <h2 className="text-sm font-semibold mb-2">Temporary password (shown once)</h2>
          <p className="text-sm font-mono mb-2 break-all">{tempPassword}</p>
          <p className="text-xs text-muted-foreground">
            Share this with the user. They must change it at next login.
          </p>
        </div>
      )}

      {error && <p className="text-sm text-destructive text-center">{error}</p>}
    </form>
  );
}
