import Link from "next/link";
import Avatar from "@/components/avatar";
import { avatarUrl } from "@/lib/media/r2";
import FollowButton from "@/components/follow-button";
import type { FollowedUser } from "@/lib/graph/service";

type FollowListItemProps = {
  user: FollowedUser;
  isFollowing: boolean;
};

export default function FollowListItem({
  user,
  isFollowing,
}: FollowListItemProps) {
  const avatarSrc = user.avatarKey ? avatarUrl(user.avatarKey) : null;
  const initials = user.displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("") || "M";

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
      <Link
        href={`/u/${user.username}`}
        className="flex items-center gap-2 min-w-0"
      >
        <Avatar
          src={avatarSrc}
          initials={initials}
          size={32}
          ariaLabel={`${user.displayName} avatar`}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-none truncate">
            {user.displayName}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground truncate">
            @{user.username}
          </p>
        </div>
      </Link>
      <FollowButton followingId={user.id} initialFollowing={isFollowing} />
    </div>
  );
}
