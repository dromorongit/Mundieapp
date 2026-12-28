"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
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
    <article className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <Link href={`/p/${post.id}`} className="block">
        <div className="flex gap-3">
          <Avatar
            src={author?.avatarUrl ?? null}
            initials={initials}
            size={32}
            ariaLabel={`${author?.displayName ?? "Author"} avatar`}
          />
          <div className="flex flex-col leading-none">
            {author && (
              <>
                <Link
                  href={`/u/${author.username}`}
                  className="text-sm font-semibold"
                >
                  {author.displayName}
                </Link>
                <span className="mt-0.5 text-xs text-muted-foreground">
                  {formatDate(post.createdAt)}
                </span>
              </>
            )}
          </div>
          {isOwn && (
            <button
              type="button"
              aria-label="Delete post"
              onClick={(e) => {
                e.stopPropagation();
                setConfirming(true);
              }}
              className="ml-auto text-xs text-muted-foreground underline hover:text-destructive"
            >
              Delete
            </button>
          )}
        </div>

        {post.content && (
          <p className="mt-3 text-sm break-words">{post.content}</p>
        )}

        {post.media && post.media.url && (
          <div className="mt-3 rounded-lg border border-border overflow-hidden">
            <Image
              src={post.media.url}
              alt="Post image"
              width={post.media.width ?? 400}
              height={post.media.height ?? 400}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              sizes="(max-width: 640px) 100vw, 480px"
              className="w-full h-auto object-cover"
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
