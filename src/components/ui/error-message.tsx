import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  /** Already-categorised, safe message — never a raw error object. */
  message?: string | null;
  title?: string;
  className?: string;
  /** Set from UserFacingError.retryable so only recoverable failures offer a retry. */
  retryable?: boolean;
  onRetry?: () => void;
};

/** Consistent inline error treatment with an announced, non-color-only cue. */
export function ErrorMessage({ message, title, className, retryable, onRetry }: Props) {
  if (!message) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        "flex items-start gap-2 rounded-lg bg-destructive/10 border border-destructive/20 px-2.5 py-1.5 text-xs font-medium text-destructive",
        className
      )}
    >
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        <p>{message}</p>
        {retryable && onRetry && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-1 h-7 border-destructive/40 text-destructive hover:bg-destructive/10"
            onClick={onRetry}
          >
            Retry
          </Button>
        )}
      </div>
    </div>
  );
}
