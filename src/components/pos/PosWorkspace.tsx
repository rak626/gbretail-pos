"use client";

import { useEffect, useState } from "react";
import { ShoppingBag, X } from "lucide-react";
import { useGroupRef } from "react-resizable-panels";
import type { Layout, LayoutChangedMeta } from "react-resizable-panels";
import { useCartStore } from "@/store/cartStore";
import { useScanFeedback } from "@/hooks/useScanFeedback";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import ProductWorkspace from "@/components/pos/ProductWorkspace";
import BillPanel from "@/components/pos/BillPanel";

const SPLIT_LAYOUT_KEY = "gbretail:pos-split-layout:v1";
const CATALOGUE_PANEL_ID = "catalogue";
const BILL_PANEL_ID = "bill";

/** Read a previously saved catalogue/bill percentage split, if it is valid. */
function readSavedLayout(): Layout | undefined {
  try {
    const raw = window.localStorage.getItem(SPLIT_LAYOUT_KEY);
    if (!raw) return undefined;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return undefined;
    const record = parsed as Record<string, unknown>;
    const catalogue = record[CATALOGUE_PANEL_ID];
    const bill = record[BILL_PANEL_ID];
    if (typeof catalogue !== "number" || typeof bill !== "number") return undefined;
    if (catalogue <= 0 || bill <= 0 || catalogue + bill < 99 || catalogue + bill > 101) return undefined;
    return { [CATALOGUE_PANEL_ID]: catalogue, [BILL_PANEL_ID]: bill };
  } catch {
    return undefined;
  }
}

/**
 * Responsive billing workspace.
 * ≥1280px: catalogue and bill as a resizable split (drag the handle,
 * double-click it to reset; the split is remembered). 768–1279px:
 * Products/Bill toggle. <768px: products with a sticky total bar and
 * the bill as a bottom sheet.
 */
export default function PosWorkspace({ counterBlocked }: { counterBlocked: boolean }) {
  const [view, setView] = useState<"products" | "cart">("products");
  const [sheetOpen, setSheetOpen] = useState(false);
  const isDesktop = useMediaQuery("(min-width: 1280px)");
  const groupRef = useGroupRef();
  // Unit count (same formula as BillTotals/BillPanel), not line count.
  const itemCount = useCartStore((s) => s.items.reduce((n, it) => n + (it.weight ? 1 : it.quantity || 1), 0));
  const openPaymentModal = useCartStore((s) => s.openPaymentModal);
  const calculateGrandTotal = useCartStore((s) => s.calculateGrandTotal);
  const grand = calculateGrandTotal();
  const hasItems = itemCount > 0;
  const { flashIndex, announcement } = useScanFeedback();

  // Restore the saved split when the desktop layout mounts.
  useEffect(() => {
    if (!isDesktop) return;
    const saved = readSavedLayout();
    if (saved) groupRef.current?.setLayout(saved);
  }, [isDesktop, groupRef]);

  const handleLayoutChanged = (layout: Layout, meta: LayoutChangedMeta) => {
    if (!meta.isUserInteraction) return;
    try {
      // Persist the requested (unclamped) layout so a window resize
      // clamped by min/max sizes does not overwrite the user's split.
      window.localStorage.setItem(SPLIT_LAYOUT_KEY, JSON.stringify(meta.requestedLayout ?? layout));
    } catch {
      // Storage unavailable (private mode / quota) — split won't persist.
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      {isDesktop ? (
        <ResizablePanelGroup
          id="pos-split"
          orientation="horizontal"
          groupRef={groupRef}
          onLayoutChanged={handleLayoutChanged}
          className="min-h-0 flex-1"
        >
          <ResizablePanel
            id={CATALOGUE_PANEL_ID}
            aria-label="Catalogue"
            defaultSize="70%"
            minSize="30%"
            maxSize="70%"
            style={{ overflow: "hidden" }}
            className="flex min-h-0 flex-col bg-muted/40 p-3"
          >
            <ProductWorkspace counterBlocked={counterBlocked} />
          </ResizablePanel>
          <ResizableHandle withHandle aria-label="Resize catalogue and bill panels" />
          <ResizablePanel
            id={BILL_PANEL_ID}
            aria-label="Bill"
            defaultSize="30%"
            minSize="30%"
            maxSize="70%"
            groupResizeBehavior="preserve-pixel-size"
            style={{ overflow: "hidden" }}
            className="flex min-h-0 flex-col bg-muted/20 p-3"
          >
            <BillPanel flashIndex={flashIndex} />
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <>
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
              Bill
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
                "md:relative md:flex-1 md:border-l md:p-3 xl:w-[clamp(380px,30%,460px)] xl:flex-none",
                "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:h-[85dvh] max-md:rounded-t-panel max-md:border-t max-md:p-3 max-md:shadow-2xl",
                sheetOpen ? "max-md:flex" : "max-md:hidden",
                view === "cart" ? "md:max-xl:flex" : "md:max-xl:hidden",
                "xl:flex"
              )}
            >
              <div className="relative mb-1 flex h-9 items-center justify-center md:hidden">
                <span aria-hidden className="h-1.5 w-12 rounded-full bg-border" />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Close bill"
                  onClick={() => setSheetOpen(false)}
                  className="absolute right-0 size-9 rounded-control"
                >
                  <X className="size-4" />
                </Button>
              </div>
              <BillPanel flashIndex={flashIndex} />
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
        </>
      )}
    </div>
  );
}
