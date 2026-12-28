import Link from "next/link";
import Image from "next/image";
import type { Post } from "@/lib/posts/service";
import Avatar from "@/components/avatar";

type PostCardProps = {
  post: Post;
  author: {
    displayName: string;
    username: string;
    avatarUrl: string | null;
  } | null;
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
  priority = false,
}: PostCardProps) {
  const initials = author?.displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("") || "M";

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
    </article>
  );
}
