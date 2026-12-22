"use client";

import { Pause } from "lucide-react";
import { useCartStore } from "@/store/cartStore";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

/**
 * Top-strip held-bills pill — visible only when bills are parked.
 * Opens the same HeldBillsDialog that F4-on-empty-cart opens.
 */
export default function HeldPill({ className }: { className?: string }) {
  const heldOrders = useCartStore((s) => s.heldOrders);
  const count = heldOrders.filter((h) => h.length > 0).length;
  if (count === 0) return null;

  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent("open-held-bills"))}
      title="Held bills (F4)"
      className={cn(
        "h-7 shrink-0 inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 text-xs font-semibold shadow-sm transition-colors hover:border-primary/40 hover:text-primary",
        className,
      )}
    >
      <Pause className="h-3.5 w-3.5" aria-hidden />
      Held {count}
      <Kbd className="hidden xl:inline-flex ml-0.5">F4</Kbd>
    </button>
  );
}
