import { redirect, notFound } from "next/navigation";
import { getSessionTokenFromRequest, getCurrentUser } from "@/lib/auth/service";
import { getPost } from "@/lib/posts/service";
import { getProfileByUserId } from "@/lib/profiles/service";
import { avatarUrl } from "@/lib/media/r2";
import PostCard from "@/components/post-card";
import LoggedInLayout from "@/components/logged-in-layout";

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
    <LoggedInLayout showBack>
      <div className="mx-auto mt-10 sm:mt-20 max-w-sm px-4 sm:px-6 lg:px-8">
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
    </LoggedInLayout>
  );
}
