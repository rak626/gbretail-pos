"use client";

import { useEffect, useRef, useState } from "react";
import { useCartStore } from "@/store/cartStore";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { clearCartWithUndo, removeItemWithUndo } from "@/lib/cartActions";
import { PackageCheck, PackageOpen, ScanLine } from "lucide-react";
import CustomerSection from "@/components/CustomerSection";
import { PickupOrderButton } from "@/components/pos/PickupOrderDialog";
import { BillLine } from "@/components/pos/BillLine";
import { BillTotals } from "@/components/pos/BillTotals";
import { PayBar } from "@/components/pos/PayBar";

type BillPanelProps = {
  /** Index of the line to flash after a scan. */
  flashIndex?: number | null;
};

/** Bill rail: customer, lines, totals and pay actions in one panel. */
export default function BillPanel({ flashIndex = null }: BillPanelProps) {
  const items = useCartStore((s) => s.items);
  const updateQty = useCartStore((s) => s.updateQty);
  const updateWeight = useCartStore((s) => s.updateWeight);
  const openLooseEditModal = useCartStore((s) => s.openLooseEditModal);
  const pickupOrder = useCartStore((s) => s.pickupOrder);
  const hydrated = useHasHydrated();
  const displayItems = hydrated ? items : [];
  const isEmpty = displayItems.length === 0;
  // Same unit count BillTotals shows, so header/totals/mobile bar agree.
  const unitCount = displayItems.reduce((n, it) => n + (it.weight ? 1 : it.quantity || 1), 0);

  // Keyboard-active line: ↑/↓ move it (see handleListKeyDown), focus syncs via
  // BillLine onActivate, and removal restores focus to the next line's value.
  const [activeIndex, setActiveIndex] = useState(0);
  const pendingFocusRef = useRef<number | null>(null);

  // Keep the newest line in view: stick to the bottom on add, and bring the
  // flashed (scanned) line into view when it is not already visible.
  const listRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(0);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (displayItems.length > prevCountRef.current) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollTo({ top: el.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
    }
    prevCountRef.current = displayItems.length;
  }, [displayItems.length]);
  useEffect(() => {
    if (flashIndex == null) return;
    listRef.current?.querySelectorAll("[data-bill-line]")[flashIndex]?.scrollIntoView({ block: "nearest" });
    setActiveIndex(flashIndex);
  }, [flashIndex, displayItems.length]);

  useEffect(() => {
    setActiveIndex((cur) => (displayItems.length === 0 ? 0 : Math.min(cur, displayItems.length - 1)));
  }, [displayItems.length]);

  useEffect(() => {
    if (pendingFocusRef.current == null || displayItems.length === 0) return;
    const target = Math.min(pendingFocusRef.current, displayItems.length - 1);
    pendingFocusRef.current = null;
    const row = listRef.current?.querySelectorAll<HTMLElement>("[data-bill-line]")[target];
    if (!row) return;
    row.scrollIntoView({ block: "nearest" });
    (row.querySelector<HTMLElement>("[data-bill-value]") ??
      row.querySelector<HTMLElement>("button:not([disabled])") ??
      row
    ).focus({ preventScroll: true });
  }, [displayItems.length]);

  const handleRemoveLine = (idx: number) => {
    // Only restore focus when the keyboard user was inside the list; a touch
    // tap leaves focus where the browser puts it.
    if (listRef.current?.contains(document.activeElement as Node)) pendingFocusRef.current = idx;
    setActiveIndex((cur) => (idx < cur ? cur - 1 : cur));
    removeItemWithUndo(idx);
  };

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    if (pickupOrder) return;
    const t = e.target as HTMLElement;
    if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable) return;
    const n = displayItems.length;
    if (n === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? Math.min(activeIndex + 1, n - 1) : Math.max(activeIndex - 1, 0);
      setActiveIndex(next);
      // Rows are already mounted, so focus the new active line immediately.
      const row = listRef.current?.querySelectorAll<HTMLElement>("[data-bill-line]")[next];
      (row?.querySelector<HTMLElement>("[data-bill-value]") ??
        row?.querySelector<HTMLElement>("button:not([disabled])") ??
        row
      )?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Delete") {
      e.preventDefault();
      handleRemoveLine(activeIndex);
    }
  };

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[600px] flex-1 flex-col overflow-hidden rounded-panel border bg-card xl:max-w-none">
      <div className="shrink-0 border-b bg-muted/20 p-2">
        <div className="grid grid-cols-[3fr_1fr] gap-2">
          <div className="min-w-0 rounded-card border bg-surface-raised">
            <CustomerSection compact hideScan />
          </div>
          <PickupOrderButton />
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between border-b px-3 py-1">
        <span className="text-meta text-muted-foreground" suppressHydrationWarning>
          <span className="font-bold text-foreground">Bill</span> · {unitCount} {unitCount === 1 ? "item" : "items"}
        </span>
        <span className="hidden items-center gap-1 text-meta text-muted-foreground xl:inline-flex" aria-hidden>
          <Kbd className="inline-flex">↑↓</Kbd> lines
          <Kbd className="inline-flex">Del</Kbd> remove
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            clearCartWithUndo();
          }}
          disabled={isEmpty}
          title="Clear bill (F8)"
          className="h-8 gap-1.5 rounded-control px-2 text-meta text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          Clear <Kbd className="hidden xl:inline-flex">F8</Kbd>
        </Button>
      </div>

      {pickupOrder && !isEmpty && (
        <div className="mx-2 mt-2 flex shrink-0 items-center gap-2 rounded-card border border-primary/25 bg-primary/5 px-2.5 py-1.5 text-meta">
          <PackageCheck className="size-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate">
            <span className="font-bold">Pickup {pickupOrder.orderNumber}</span>
            <span className="text-muted-foreground"> · prices frozen</span>
          </span>
        </div>
      )}

      <div ref={listRef} onKeyDown={handleListKeyDown} className="min-h-0 flex-1 overflow-y-auto">
        {isEmpty ? (
          <div className="flex h-full min-h-32 flex-col items-center justify-center gap-2 px-4 py-6 text-center">
            <div className="flex size-10 items-center justify-center rounded-card border border-dashed bg-muted/40">
              <PackageOpen className="size-5 text-muted-foreground/60" />
            </div>
            <div className="text-body font-semibold">No items</div>
            <div className="text-meta text-muted-foreground">Scan a barcode or search to add.</div>
            <span className="mt-1 hidden items-center gap-1 text-meta text-muted-foreground sm:inline-flex">
              <ScanLine className="size-3.5" /> Press <Kbd>F2</Kbd>
            </span>
          </div>
        ) : (
          displayItems.map((it, idx) => (
            <BillLine
              key={it.productId || `${it.name}-${it.price}-${idx}`}
              item={it}
              index={idx}
              onUpdateQty={updateQty}
              onUpdateWeight={updateWeight}
              onLooseEdit={openLooseEditModal}
              onRemove={handleRemoveLine}
              readOnly={!!pickupOrder}
              flash={flashIndex === idx}
              active={idx === activeIndex}
              onActivate={setActiveIndex}
            />
          ))
        )}
      </div>

      <BillTotals />
      <PayBar />
    </div>
  );
}
