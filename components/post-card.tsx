"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { LuTrash2 } from "react-icons/lu";
import { useState } from "react";
import type { Post } from "@/lib/posts/service";
import Avatar from "@/components/avatar";

type PostCardProps = {
  post: Post;
  author: {
    displayName: string;
    username: string;
    avatarUrl: string | null;
  } | null;
  currentUserId?: string | null;
  priority?: boolean;
};

function formatDate(value: Date | string): string {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatRelativeTime(value: Date | string): string {
  const date = new Date(value);
  const now = Date.now();
  const totalSeconds = Math.floor((date.getTime() - now) / 1000);
  const abs = Math.abs(totalSeconds);
  const sign = totalSeconds < 0 ? "-" : "";
  if (abs < 60) return "0m";
  const minutes = Math.floor(abs / 60);
  if (minutes < 60) return `${sign}${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${sign}${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${sign}${days}d`;
  return formatDate(date);
}

export default function PostCard({
  post,
  author,
  currentUserId = null,
  priority = false,
}: PostCardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOwn = currentUserId != null && post.authorId === currentUserId;

  const initials = author?.displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("") || "M";

  async function handleDelete() {
    if (!isOwn) return;
    setError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/posts/${post.id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(body.error ?? "Failed to delete post");
      }
      if (pathname.startsWith("/p/")) {
        router.push(`/u/${author?.username ?? ""}`);
      } else {
        router.refresh();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete post",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <article className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-start gap-3">
        {author ? (
          <Link href={`/u/${author.username}`} className="flex items-start gap-3">
            <Avatar
              src={author.avatarUrl ?? null}
              initials={initials}
              size={32}
              ariaLabel={`${author.displayName} avatar`}
            />
            <div className="flex flex-col leading-none">
              <span className="text-sm font-semibold">
                {author.displayName}
              </span>
              <span className="mt-0.5 text-xs text-muted-foreground">
                @{author.username} · {formatRelativeTime(post.createdAt)}
              </span>
            </div>
          </Link>
        ) : (
          <span className="mt-0.5 text-xs text-muted-foreground">
            {formatRelativeTime(post.createdAt)}
          </span>
        )}
        {isOwn && (
          <button
            type="button"
            aria-label="Delete post"
            onClick={() => setConfirming(true)}
            className="ml-auto p-2 text-muted-foreground hover:text-destructive transition-colors"
            style={{ minHeight: 44, minWidth: 44 }}
          >
            <LuTrash2 size="16" stroke="1.5" />
          </button>
        )}
      </div>

      <Link href={`/p/${post.id}`} className="block">
        {post.content && (
          <p className="mt-3 text-base leading-relaxed break-words">
            {post.content}
          </p>
        )}

        {post.media && post.media.url && (
          <div className="mt-3 rounded-xl border border-border overflow-hidden">
            <Image
              src={post.media.url}
              alt="Post image"
              width={post.media.width ?? 400}
              height={post.media.height ?? 400}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              sizes="(max-width: 640px) 100vw, 480px"
              className="w-full h-auto object-cover block"
              unoptimized
            />
          </div>
        )}
      </Link>

      {isOwn && confirming && (
        <div className="mt-4 rounded-lg border border-border bg-card p-3 shadow-sm">
          <p className="text-sm text-muted-foreground">
            Delete this post? This cannot be undone.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
              style={{ minHeight: 36 }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="flex items-center justify-center gap-2 rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground shadow-sm hover:bg-destructive/90 transition-colors disabled:opacity-50 disabled:pointer-events-none"
              style={{ minHeight: 36 }}
            >
              {deleting ? "Deleting…" : "Delete"}
            </button>
          </div>
          {error && (
            <p className="mt-2 text-xs text-destructive">{error}</p>
          )}
        </div>
      )}
    </article>
  );
}
