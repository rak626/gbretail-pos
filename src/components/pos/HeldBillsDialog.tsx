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
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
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
          <div className="grid gap-2 max-h-[50vh] overflow-auto">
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
                    "flex items-center gap-2 rounded-xl border bg-card p-2.5 cursor-pointer transition-colors",
                    pos === selectedPos && "border-primary ring-1 ring-primary/60 bg-primary/5",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-bold">Bill {idx + 1}</span>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {items.length} {items.length === 1 ? "item" : "items"}
                      </span>
                      <span className="text-[14px] font-extrabold tabular-nums ml-auto">
                        {formatINR(total)}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                      {preview}
                      {items.length > 2 ? ` +${items.length - 2} more` : ""}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="h-9 shrink-0"
                    onClick={() => resume(idx)}
                    title="Resume this bill (Shift+R)"
                  >
                    <Undo2 className="w-3.5 h-3.5" /> Resume
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    onClick={() => discardHeldOrder(idx)}
                    aria-label={`Delete held bill ${idx + 1}`}
                    title="Delete held bill (Shift+D)"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        {visible.length > 0 && (
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1 flex-wrap">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> select • <Kbd>Shift+R</Kbd> resume • <Kbd>Shift+D</Kbd> delete • <Kbd>Esc</Kbd> closes
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={clearHeldOrders}
              title="Clear all held bills (Shift+C)"
            >
              Clear all <Kbd>Shift+C</Kbd>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
