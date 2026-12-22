"use client";

import { useCallback, useEffect, useState } from "react";
import { useCartStore } from "@/store/cartStore";
import { formatINR } from "@/lib/format";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { ReceiptText, Trash2, Undo2 } from "lucide-react";

/**
 * Kiosk held-bills viewer — list-only resume, no store migration.
 * Open via `open-held-bills` window event (Hold button when cart is empty,
 * F4 / Shift+H with empty cart). Esc closes via Dialog default.
 */
export default function HeldBillsDialog() {
  const [open, setOpen] = useState(false);
  // Position within the visible list (ghost entries excluded) that the
  // keyboard shortcuts act on. Clicking/hovering a card also selects it.
  const [selected, setSelected] = useState(0);
  const heldOrders = useCartStore((s) => s.heldOrders);
  const cartCount = useCartStore((s) => s.items.length);
  const resumeOrderByIndex = useCartStore((s) => s.resumeOrderByIndex);
  const discardHeldOrder = useCartStore((s) => s.discardHeldOrder);
  const clearHeldOrders = useCartStore((s) => s.clearHeldOrders);

  useEffect(() => {
    const h = () => {
      setSelected(0);
      setOpen(true);
    };
    window.addEventListener("open-held-bills", h);
    return () => window.removeEventListener("open-held-bills", h);
  }, []);

  const resume = useCallback(
    (idx: number) => {
      resumeOrderByIndex(idx);
      setOpen(false);
      // Return focus to scan so the cashier keeps billing without a mouse.
      setTimeout(() => window.dispatchEvent(new CustomEvent("focus-search")), 60);
    },
    [resumeOrderByIndex]
  );

  // Legacy empty parks (held [] before the empty-guard) — hide, offer one-tap cleanup.
  const visible = heldOrders
    .map((items, idx) => ({ items, idx }))
    .filter(({ items }) => items.length > 0);
  const ghostCount = heldOrders.length - visible.length;
  const selectedPos = Math.min(selected, Math.max(0, visible.length - 1));

  // Modal-local shortcuts, capture phase so they win over the global
  // billing shortcuts (which map Shift+D to discount) while this is open.
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        setSelected((s) => Math.min(s + 1, Math.max(0, visible.length - 1)));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setSelected((s) => Math.max(0, s - 1));
        return;
      }
      if (!e.shiftKey) return;
      if (e.code === "KeyC") {
        e.preventDefault();
        e.stopPropagation();
        clearHeldOrders();
        return;
      }
      const entry = visible[selectedPos];
      if (!entry) return;
      if (e.code === "KeyR") {
        e.preventDefault();
        e.stopPropagation();
        resume(entry.idx);
      } else if (e.code === "KeyD") {
        e.preventDefault();
        e.stopPropagation();
        discardHeldOrder(entry.idx);
      }
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, [open, visible, selectedPos, resume, discardHeldOrder, clearHeldOrders]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 overflow-hidden p-4 sm:max-w-lg sm:p-5 [&>*]:min-w-0">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <ReceiptText className="w-4 h-4" />
            Held bills
            {visible.length > 0 && (
              <Badge variant="secondary" className="rounded-full">
                {visible.length}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {visible.length === 0 ? (
          <div className="py-8 text-center">
            <div className="text-sm font-semibold">No held bills</div>
            <div className="text-xs text-muted-foreground mt-1">
              {ghostCount > 0
                ? `${ghostCount} empty ${ghostCount === 1 ? "entry" : "entries"} hidden — clear them below.`
                : "Hold the current bill with F4 to park it here."}
            </div>
            {ghostCount > 0 && (
              <Button variant="outline" size="sm" className="mt-4" onClick={clearHeldOrders}>
                Clear empty entries
              </Button>
            )}
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 gap-2.5 overflow-y-auto overflow-x-hidden pr-1">
            {visible.map(({ items, idx }, pos) => {
              const total = items.reduce((sum, it) => sum + (it.lineTotal || 0), 0);
              const preview = items
                .slice(0, 2)
                .map((it) => it.name)
                .join(" • ");
              return (
                <div
                  key={idx}
                  data-selected={pos === selectedPos || undefined}
                  onClick={() => setSelected(pos)}
                  onMouseEnter={() => setSelected(pos)}
                  className={cn(
                    "min-w-0 rounded-2xl border p-3.5 cursor-pointer transition-all",
                    pos === selectedPos
                      ? "border-primary/50 bg-primary/[0.05] ring-2 ring-primary/15 shadow-sm"
                      : "border-border/70 bg-card hover:border-primary/30 hover:shadow-sm",
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold",
                            pos === selectedPos
                              ? "bg-primary text-primary-foreground"
                              : "bg-primary/10 text-primary",
                          )}
                        >
                          {pos + 1}
                        </span>
                        <span className="text-sm font-bold">Bill {idx + 1}</span>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {items.length} {items.length === 1 ? "item" : "items"}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground truncate mt-1.5">
                        {preview}
                        {items.length > 2 ? ` +${items.length - 2} more` : ""}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2.5">
                      <span className="text-[15px] font-extrabold tabular-nums leading-none pt-0.5">
                        {formatINR(total)}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          className="h-8 shrink-0 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-emerald-500 active:scale-[0.97]"
                          onClick={() => resume(idx)}
                          title="Resume this bill (⇧R)"
                        >
                          <Undo2 className="w-3.5 h-3.5" /> Resume
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          onClick={() => discardHeldOrder(idx)}
                          aria-label={`Delete held bill ${idx + 1}`}
                          title="Delete held bill (⇧D)"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {visible.length > 0 && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-1">
            <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1 flex-wrap">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> select • <Kbd>⇧R</Kbd> resume • <Kbd>⇧D</Kbd> delete • <Kbd>Esc</Kbd> closes
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={clearHeldOrders}
              title="Clear all held bills (⇧C)"
            >
              Clear all <Kbd>⇧C</Kbd>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
