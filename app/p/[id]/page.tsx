import { redirect, notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { getSessionTokenFromRequest } from "@/lib/auth/service";
import { getPost } from "@/lib/posts/service";
import { getProfileByUserId } from "@/lib/profiles/service";
import { avatarUrl } from "@/lib/media/r2";
import Avatar from "@/components/avatar";

export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const token = await getSessionTokenFromRequest();
  if (!token) {
    redirect("/auth/login");
  }

  const post = await getPost(id);
  if (!post) {
    notFound();
  }

  const author =
    post.authorId != null ? await getProfileByUserId(post.authorId) : null;
  const avatarSrc = author?.avatarKey ? avatarUrl(author.avatarKey) : null;
  const initials = author?.displayName
    ?.split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("") || "M";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto mt-10 sm:mt-20 max-w-sm px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← Back to home
        </Link>

        <article className="rounded-lg border border-border bg-card p-4 shadow-sm">
          <div className="flex gap-3 mb-4">
            <Avatar src={avatarSrc} initials={initials} size={32} />
            <div className="flex flex-col leading-none">
              {author ? (
                <>
                  <Link
                    href={`/u/${author.username}`}
                    className="text-sm font-semibold"
                  >
                    {author.displayName}
                  </Link>
                  <span className="mt-0.5 text-xs text-muted-foreground">
                    @{author.username}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          {post.content && (
            <p className="mb-4 text-sm break-words">{post.content}</p>
          )}

          {post.media && post.media.url && (
            <div className="rounded-lg border border-border overflow-hidden mb-4">
              <Image
                src={post.media.url}
                alt="Post image"
                width={post.media.width ?? 400}
                height={post.media.height ?? 400}
                loading="eager"
                decoding="async"
                sizes="(max-width: 640px) 100vw, 480px"
                className="w-full h-auto object-cover"
                unoptimized
              />
            </div>
          )}

          <Link
            href={`/u/${author?.username ?? ""}`}
            className="text-xs font-medium text-primary hover:underline"
          >
            {author ? `View @${author.username}'s profile` : "View profile"}
          </Link>
        </article>
      </div>
    </div>
  );
}
