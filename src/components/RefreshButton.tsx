"use client";

import type { ComponentProps } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  onClick: () => void;
  loading?: boolean;
  label?: string;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
  disabled?: boolean;
  title?: string;
};

// One Refresh button for the whole POS: ghost compact by default, spinner
// while loading, icon-only when size="icon".
export default function RefreshButton({
  onClick,
  loading = false,
  label = "Refresh",
  variant = "ghost",
  size = "sm",
  className,
  disabled,
  title,
}: Props) {
  const iconOnly = size === "icon";
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={onClick}
      disabled={disabled || loading}
      title={title ?? (iconOnly ? label : undefined)}
      aria-label={iconOnly ? label : undefined}
      className={cn(!iconOnly && "h-8 text-xs", className)}
    >
      <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
      {!iconOnly && label}
    </Button>
  );
}
