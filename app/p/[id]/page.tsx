import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { getSessionTokenFromRequest, getCurrentUser } from "@/lib/auth/service";
import { getPost } from "@/lib/posts/service";
import { getProfileByUserId } from "@/lib/profiles/service";
import { avatarUrl } from "@/lib/media/r2";
import PostCard from "@/components/post-card";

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

  const user = await getCurrentUser(token);
  const currentUserId = user?.id ?? null;

  const author =
    post.authorId != null ? await getProfileByUserId(post.authorId) : null;
  const avatarSrc = author?.avatarKey ? avatarUrl(author.avatarKey) : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto mt-10 sm:mt-20 max-w-sm px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← Back to home
        </Link>

        <PostCard
          post={post}
          author={
            author
              ? {
                  displayName: author.displayName,
                  username: author.username,
                  avatarUrl: avatarSrc,
                }
              : null
          }
          currentUserId={currentUserId}
        />
      </div>
    </div>
  );
}
