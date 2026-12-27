import { cn } from "@/lib/utils";

type AvatarProps = {
  src: string | null;
  initials: string;
  size?: number;
  className?: string;
  ariaLabel?: string;
};

export default function Avatar({
  src,
  initials,
  size = 48,
  className,
  ariaLabel = "Profile avatar",
}: AvatarProps) {
  const sizeClass = size === 48 ? "h-12 w-12" : size === 32 ? "h-8 w-8" : "h-20 w-20";
  const textSize = size === 48 ? "text-base" : size === 32 ? "text-sm" : "text-2xl";

  return (
    <div className={cn("relative", className)} aria-label={ariaLabel}>
      {src ? (
        <img
          src={src}
          alt="Profile avatar"
          width={size}
          height={size}
          className={cn("rounded-full object-cover", sizeClass)}
          decoding="async"
        />
      ) : (
        <div
          className={cn(
            "rounded-full bg-primary flex items-center justify-center",
            sizeClass,
            textSize,
            "font-semibold text-primary-foreground shadow-md",
          )}
        >
          {initials}
        </div>
      )}
    </div>
  );
}
