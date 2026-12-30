"use client";

type PostSkeletonProps = {
  count?: number;
};

export default function PostSkeleton({ count = 3 }: PostSkeletonProps) {
  return (
    <div className="space-y-4">
      {[...Array(count)].map((_, index) => (
        <article
          key={index}
          className="rounded-lg border border-border bg-card p-4 shadow-sm animate-pulse"
        >
          <div className="flex gap-3">
            <div className="h-8 w-8 rounded-full bg-muted" />
            <div className="flex flex-col leading-none">
              <div className="h-4 w-24 rounded bg-muted" />
              <div className="mt-1 h-3 w-16 rounded bg-muted" />
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="h-4 w-3/4 rounded bg-muted" />
            <div className="h-4 w-1/2 rounded bg-muted" />
          </div>

          <div className="mt-3 rounded-lg border border-border bg-muted h-48" />
        </article>
      ))}
    </div>
  );
}
