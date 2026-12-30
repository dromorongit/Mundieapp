"use client";

import { useState } from "react";

type FollowButtonProps = {
  followingId: string;
  initialFollowing?: boolean;
  className?: string;
};

export default function FollowButton({
  followingId,
  initialFollowing = false,
  className,
}: FollowButtonProps) {
  const [following, setFollowing] = useState(initialFollowing);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    if (loading) return;
    setError(null);
    setLoading(true);

    const next = !following;
    setFollowing(next);

    try {
      const res = next
        ? await fetch("/api/follows", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ followingId }),
          })
        : await fetch(`/api/follows/${encodeURIComponent(followingId)}`, {
            method: "DELETE",
          });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(
          body.error ?? (next ? "Failed to follow user" : "Failed to unfollow user"),
        );
      }
    } catch (err) {
      setFollowing(!next);
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        aria-pressed={following}
        aria-label={following ? "Unfollow user" : "Follow user"}
        className="flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
        style={{ minHeight: 44, minWidth: 44 }}
      >
        {loading
          ? following
            ? "Unfollowing…"
            : "Following…"
          : following
            ? "Following"
            : "Follow"}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
