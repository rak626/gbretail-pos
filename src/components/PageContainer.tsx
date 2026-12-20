import { cn } from "@/lib/utils";

/**
 * The shared page frame: scrollable full-height area with a centered,
 * max-width content column. Every admin page should use it so offline and
 * online screens line up the same way.
 */
export default function PageContainer({
  children,
  maxWidth = "max-w-7xl",
}: {
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <div className="flex-1 overflow-auto p-3">
      <div className={cn("mx-auto space-y-4", maxWidth)}>{children}</div>
    </div>
  );
}
