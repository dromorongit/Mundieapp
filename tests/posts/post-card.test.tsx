import { describe, it, expect, vi } from "vitest";
import { renderToString } from "react-dom/server";
import PostCard from "@/components/post-card";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
}));

const author = {
  displayName: "Ada Lovelace",
  username: "ada",
  avatarUrl: null,
};

const basePost = {
  id: "post-1",
  authorId: "user-1",
  content: "Hello world",
  media: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("PostCard delete button", () => {
  it("shows the delete button to the post owner", () => {
    const html = renderToString(
      <PostCard post={basePost} author={author} currentUserId="user-1" />,
    );
    expect(html).toContain('aria-label="Delete post"');
  });

  it("hides the delete button for other users", () => {
    const html = renderToString(
      <PostCard post={basePost} author={author} currentUserId="user-2" />,
    );
    expect(html).not.toContain('aria-label="Delete post"');
  });

  it("hides the delete button when there is no viewer", () => {
    const html = renderToString(
      <PostCard post={basePost} author={author} currentUserId={null} />,
    );
    expect(html).not.toContain('aria-label="Delete post"');
  });
});

describe("PostCard relative time", () => {
  const now = new Date();
  const offset = (seconds: number) =>
    new Date(now.getTime() + seconds * 1000);

  it("never shows a negative relative time", () => {
    const past = renderToString(
      <PostCard
        post={{ ...basePost, createdAt: offset(-3 * 60 * 60) }}
        author={author}
        currentUserId={null}
      />,
    );
    const future = renderToString(
      <PostCard
        post={{ ...basePost, createdAt: offset(1 * 24 * 60 * 60) }}
        author={author}
        currentUserId={null}
      />,
    );
    expect(past).not.toContain("-3h");
    expect(future).not.toContain("-1d");
    // The relative-time portion must never carry a leading minus sign.
    const timeOf = (html: string) =>
      html.match(/· <!-- -->([^<]*)<!-- --><\/span>/)?.[1] ?? "";
    expect(timeOf(past)).not.toMatch(/^-/);
    expect(timeOf(future)).not.toMatch(/^-/);
  });

  it("shows 'now' for posts under a minute old", () => {
    const html = renderToString(
      <PostCard
        post={{ ...basePost, createdAt: offset(-30) }}
        author={author}
        currentUserId={null}
      />,
    );
    expect(html).toContain("now");
  });
});
