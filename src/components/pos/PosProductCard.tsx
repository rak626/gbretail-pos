"use client";

import { formatLooseQty, formatPriceCompact } from "@/lib/format";
import { isLowStock, isOutOfStock, sellPriceOf } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { Kbd } from "@/components/ui/kbd";
import type { Product } from "@/types";
import { Plus } from "lucide-react";

type Props = {
  product: Product;
  onAdd: (p: Product) => void;
  /** 1–9 hint for the quick-add keys, shown on the first nine visible tiles. */
  quickKey?: number;
};

/**
 * Product tile: whole card is one tap target. Name gets two lines with the
 * price beside it, and stock only appears when it matters (low or out) so a
 * healthy catalog stays quiet.
 */
export default function PosProductCard({ product: p, onAdd, quickKey }: Props) {
  const out = isOutOfStock(p);
  const low = !out && isLowStock(p);
  const price = sellPriceOf(p);
  const unitText = p.is_loose
    ? "per kg"
    : p.unit && !/^(pc|pcs|pcs\.)$/i.test(p.unit)
      ? `per ${p.unit}`
      : "";
  const stockLabel =
    typeof p.stockQuantity === "number"
      ? p.is_loose
        ? `${formatLooseQty(p.stockQuantity)} left`
        : `${p.stockQuantity} left`
      : "";
  const label = [p.name, formatPriceCompact(price), unitText, out ? "out of stock" : low ? stockLabel : ""]
    .filter(Boolean)
    .join(", ");

  return (
    <button
      type="button"
      onClick={() => onAdd(p)}
      disabled={out}
      aria-label={label}
      aria-keyshortcuts={quickKey ? String(quickKey) : undefined}
      title={p.name}
      className={cn(
        "group flex h-full w-full flex-col rounded-card border border-border/60 bg-surface-raised p-3 text-left text-card-foreground shadow-xs transition-all duration-150",
        "hover:border-primary/40 hover:shadow-sm active:scale-[0.99]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        out ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        {quickKey != null ? (
          <Kbd className="h-5 min-w-5 justify-center px-1 text-[10px]" aria-hidden>
            {quickKey}
          </Kbd>
        ) : (
          <span />
        )}
        <span
          aria-hidden
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary transition-colors",
            !out && "group-hover:bg-primary group-hover:text-primary-foreground"
          )}
        >
          <Plus className="h-4 w-4" />
        </span>
      </div>

      <div className="mt-1 flex items-start justify-between gap-2">
        <div className="line-clamp-2 min-h-[2.5rem] min-w-0 text-[13px] font-medium leading-snug">{p.name}</div>
        <span className="shrink-0 text-[15px] font-semibold tabular-nums tracking-tight">
          {formatPriceCompact(price)}
        </span>
      </div>
      {unitText && <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{unitText}</div>}

      <div className="mt-auto flex items-center pt-2">
        {out ? (
          <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">Out</span>
        ) : low ? (
          <span className="whitespace-nowrap rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-semibold text-warning-foreground">
            {stockLabel || "Low"}
          </span>
        ) : null}
      </div>
    </button>
  );
}
