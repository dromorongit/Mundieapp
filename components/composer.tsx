"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const MAX_CONTENT_LENGTH = 500;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function Composer() {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const previewUrlRef = useRef<string | null>(null);

  const clearPreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreview(null);
    setFile(null);
  }, []);

  useEffect(() => {
    previewUrlRef.current = preview;
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, [preview]);

  function handleContentChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setError("");
    setContent(e.target.value);
  }

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] ?? null;
    setError("");
    if (!selected) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(selected.type)) {
      setError("Image must be a JPEG, PNG, or WebP file.");
      e.target.value = "";
      return;
    }
    if (selected.size > MAX_IMAGE_BYTES) {
      setError("Image must be at most 10 MB.");
      e.target.value = "";
      return;
    }
    setFile(selected);
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const url = URL.createObjectURL(selected);
    previewUrlRef.current = url;
    setPreview(url);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const text = content.trim();
    if (!text && !file) {
      setError("Add text or an image before posting.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      if (text) formData.set("content", text);
      if (file) formData.set("file", file);

      const res = await fetch("/api/posts", { method: "POST", body: formData });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        post?: { id: string };
      };
      if (!res.ok) {
        setError(data.error || "Failed to create post. Try again.");
        return;
      }

      setContent("");
      setFile(null);
      clearPreview();
      setUploading(false);

      if (data.post?.id) {
        void router.push(`/p/${data.post.id}`);
        void router.refresh();
      } else {
        void router.push("/");
        void router.refresh();
      }
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setUploading(false);
    }
  }

  const remaining = MAX_CONTENT_LENGTH - content.length;

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="space-y-2">
        <label htmlFor="composer-content" className="text-sm font-medium">
          New post
        </label>
        <textarea
          id="composer-content"
          maxLength={MAX_CONTENT_LENGTH}
          value={content}
          onChange={handleContentChange}
          placeholder="What's happening in your world?"
          className="w-full rounded-lg border border-input bg-background px-4 py-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-70"
          style={{ minHeight: 120, resize: "none" }}
        />
        <div className="flex justify-between text-xs">
          <span
            className={
              content.length >= MAX_CONTENT_LENGTH
                ? "text-destructive"
                : "text-muted-foreground"
            }
          >
            {content.length} / {MAX_CONTENT_LENGTH}
          </span>
          {remaining > 0 && remaining <= 25 && (
            <span className="text-muted-foreground">{remaining} left</span>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="composer-image" className="text-sm font-medium">
          Image
        </label>
        <input
          id="composer-image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleImageChange}
          className="sr-only"
        />
        <button
          type="button"
          onClick={() => {
            const input = document.getElementById(
              "composer-image",
            ) as HTMLInputElement | null;
            input?.click();
          }}
          disabled={uploading}
          className="flex items-center gap-2 rounded-lg border border-input bg-background px-4 py-2 text-sm shadow-sm disabled:opacity-70 disabled:cursor-not-allowed"
          style={{ minHeight: 48 }}
        >
          {uploading ? "Uploading..." : "Add image"}
        </button>
        {file && preview && (
          <div className="flex items-center gap-2">
            <img
              src={preview}
              alt="Image preview"
              width={96}
              height={96}
              className="rounded-lg object-cover"
              decoding="async"
            />
            <button
              type="button"
              onClick={clearPreview}
              className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-destructive shadow-sm"
              style={{ minHeight: 48 }}
            >
              Remove
            </button>
          </div>
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <button
        type="submit"
        disabled={uploading || (!content.trim() && !file)}
        className="w-full flex items-center justify-center gap-2 rounded-lg border border-transparent bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
        style={{ minHeight: 48 }}
      >
        {uploading ? "Posting..." : "Post"}
      </button>
    </form>
  );
}
