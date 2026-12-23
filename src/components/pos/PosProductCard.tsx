"use client";

import { formatINR } from "@/lib/format";
import { isLowStock, isOutOfStock } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { Kbd } from "@/components/ui/kbd";
import type { Product } from "@/types";
import { Plus } from "lucide-react";

const CATEGORY_DOT: Record<string, string> = {
  Staples: "bg-primary",
  "Loose Items": "bg-primary",
  Packaged: "bg-blue-500",
  Snacks: "bg-amber-500",
  Dairy: "bg-sky-500",
  Vegetables: "bg-emerald-500",
  Spices: "bg-orange-500",
};

function dotFor(category?: string | null) {
  if (!category) return "bg-muted-foreground";
  return CATEGORY_DOT[category] ?? "bg-violet-500";
}

type Props = {
  product: Product;
  onAdd: (p: Product) => void;
  /** 1–9 hint for the quick-add keys, shown on the first nine visible tiles. */
  quickKey?: number;
};

/**
 * Fatigue-free product tile: big tap target, scannable price,
 * category dot + stock dot, full-card tap adds to cart.
 * A real <button> so Enter/Space and screen readers work for free.
 */
export default function PosProductCard({ product: p, onAdd, quickKey }: Props) {
  const out = isOutOfStock(p);
  const low = !out && isLowStock(p);
  const price = p.price || p.rate_per_kg || 0;
  const label = `${p.name}, ${formatINR(price)}${p.is_loose ? " per kg" : ""}${out ? ", out of stock" : ""}`;

  return (
    <button
      type="button"
      onClick={() => onAdd(p)}
      disabled={out}
      aria-label={label}
      aria-keyshortcuts={quickKey ? String(quickKey) : undefined}
      className={cn(
        "group flex h-full w-full flex-col justify-between gap-2 rounded-2xl border bg-card p-3.5 text-left text-card-foreground shadow-xs transition-all",
        "hover:border-primary/40 hover:-translate-y-px active:translate-y-0 active:scale-[0.98]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        out ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      )}
    >
      <div className="flex min-w-0 items-start gap-2">
        <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", dotFor(p.category))} />
        <div className="min-h-[40px] flex-1 line-clamp-2 text-[15px] font-semibold leading-snug">{p.name}</div>
        {quickKey != null && (
          <Kbd className="mt-0.5 shrink-0" aria-hidden>
            {quickKey}
          </Kbd>
        )}
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary">
          <Plus className="h-5 w-5" />
        </span>
      </div>
      <div className="flex items-center gap-2 pl-4">
        <span className="text-[18px] font-extrabold tabular-nums tracking-tight">{formatINR(price)}</span>
        {p.is_loose && <span className="text-[12px] font-semibold text-muted-foreground">/kg</span>}
        {out && (
          <span className="ml-auto flex items-center gap-1 text-[11px] font-bold text-destructive">
            <span className="h-1.5 w-1.5 rounded-full bg-destructive" /> Out
            {typeof p.stockQuantity === "number" ? ` • ${p.stockQuantity}` : ""}
          </span>
        )}
        {low && (
          <span className="ml-auto flex items-center gap-1 text-[11px] font-bold text-amber-600">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Low
            {typeof p.stockQuantity === "number" ? ` • ${p.stockQuantity} left` : ""}
          </span>
        )}
        {!out && !low && typeof p.stockQuantity === "number" && (
          <span className="ml-auto text-[11px] font-medium tabular-nums text-muted-foreground">
            {p.stockQuantity} left
          </span>
        )}
        {!out && !low && p.stockQuantity == null && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
      </div>
    </button>
  );
}
