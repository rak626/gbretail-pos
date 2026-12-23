"use client";

import { useState } from "react";
import { ShoppingBag, X } from "lucide-react";
import { useCartStore } from "@/store/cartStore";
import { useScanFeedback } from "@/hooks/useScanFeedback";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import ProductWorkspace from "@/components/pos/ProductWorkspace";
import BillPanel from "@/components/pos/BillPanel";

/**
 * Responsive billing workspace.
 * ≥1280px: products + fixed bill rail. 768–1279px: Products/Cart toggle.
 * <768px: products with a sticky total bar and the bill as a bottom sheet.
 */
export default function PosWorkspace({ counterBlocked }: { counterBlocked: boolean }) {
  const [view, setView] = useState<"products" | "cart">("products");
  const [sheetOpen, setSheetOpen] = useState(false);
  const itemCount = useCartStore((s) => s.items.length);
  const openPaymentModal = useCartStore((s) => s.openPaymentModal);
  const calculateGrandTotal = useCartStore((s) => s.calculateGrandTotal);
  const grand = calculateGrandTotal();
  const hasItems = itemCount > 0;
  const { flashIndex, announcement, muted, toggleMuted } = useScanFeedback();

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      {/* Tablet toggle (768–1279px) */}
      <div className="hidden shrink-0 items-center gap-1 border-b bg-card px-2 py-1.5 md:flex xl:hidden">
        <Button
          variant={view === "products" ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={view === "products"}
          onClick={() => setView("products")}
          className="h-control-dense rounded-control px-3 text-body"
        >
          Products
        </Button>
        <Button
          variant={view === "cart" ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={view === "cart"}
          onClick={() => setView("cart")}
          className="h-control-dense gap-1.5 rounded-control px-3 text-body"
        >
          Cart
          <Badge variant="secondary" className="rounded-full px-1.5 text-meta">
            {itemCount}
          </Badge>
        </Button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Products: always on mobile and desktop; toggled on tablet */}
        <section
          className={cn(
            "min-h-0 flex-1 flex-col overflow-hidden bg-muted/40 p-3",
            "max-md:flex",
            view === "cart" ? "md:max-xl:hidden" : "md:max-xl:flex",
            "xl:flex"
          )}
        >
          <ProductWorkspace counterBlocked={counterBlocked} />
        </section>

        {/* Bill: rail on desktop, toggled pane on tablet, bottom sheet on mobile */}
        <section
          aria-label="Bill"
          className={cn(
            "min-h-0 flex-col overflow-hidden bg-muted/20",
            "md:relative md:flex-1 md:border-l md:p-3 xl:w-[440px] xl:flex-none",
            "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:h-[85dvh] max-md:rounded-t-panel max-md:border-t max-md:p-3 max-md:shadow-2xl",
            sheetOpen ? "max-md:flex" : "max-md:hidden",
            view === "cart" ? "md:max-xl:flex" : "md:max-xl:hidden",
            "xl:flex"
          )}
        >
          <div className="mb-2 flex justify-end md:hidden">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close bill"
              onClick={() => setSheetOpen(false)}
              className="size-7 rounded-control"
            >
              <X className="size-4" />
            </Button>
          </div>
          <BillPanel flashIndex={flashIndex} scanMuted={muted} onToggleScanMuted={toggleMuted} />
        </section>
      </div>

      {sheetOpen && (
        <button
          type="button"
          aria-label="Close bill"
          onClick={() => setSheetOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
        />
      )}

      {/* Mobile sticky total + pay (below 768px) */}
      <div className="flex shrink-0 items-center gap-2 border-t bg-card p-2 md:hidden">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label={`View bill: ${itemCount} items, ${formatINR(grand)}`}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-control px-2 py-1 text-left"
        >
          <ShoppingBag className="size-4 shrink-0 text-primary" />
          <span className="min-w-0">
            <span className="block text-meta text-muted-foreground">
              {itemCount} {itemCount === 1 ? "item" : "items"}
            </span>
            <span className="block text-emphasis font-bold tabular-nums">{formatINR(grand)}</span>
          </span>
        </button>
        <Button
          onClick={openPaymentModal}
          disabled={!hasItems}
          className="h-control-primary rounded-control px-5 text-body font-bold"
        >
          Pay
        </Button>
      </div>
    </div>
  );
}
