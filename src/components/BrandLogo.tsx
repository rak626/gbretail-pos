import { cn } from "@/lib/utils";

/** Official GB Retail lockup: Version 3 icon + wordmark + EST. 1992 line. */
export default function BrandLogo({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-2.5 min-w-0", className)}>
      {/* Version 3 asset; object-contain keeps the non-square source undistorted. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny WebP brand mark; image optimization adds no value */}
      <img
        src="/brand/pos-icon.webp"
        alt={compact ? "GB Retail" : ""}
        className="size-9 shrink-0 object-contain"
      />
      {!compact && (
        <div className="leading-tight shrink-0">
          <div className="font-bold tracking-tight text-[15px] leading-none">GB Retail</div>
          <div className="text-[9px] font-semibold tracking-[0.16em] text-primary dark:text-primary-dark leading-none mt-0.5">
            EST. 1992
          </div>
        </div>
      )}
    </div>
  );
}
