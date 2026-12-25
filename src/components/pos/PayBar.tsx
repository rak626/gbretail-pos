"use client";

import { useEffect, useState } from "react";
import { BadgePercent, Pause, Plus } from "lucide-react";
import { useCartStore } from "@/store/cartStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatINR } from "@/lib/format";

/**
 * Stable bill actions: secondary toolbar above one fixed-height Pay button.
 * Discount lives in an anchored popover so the bar never reflows.
 */
export function PayBar() {
  const items = useCartStore((s) => s.items);
  const discount = useCartStore((s) => s.discount);
  const applyDiscount = useCartStore((s) => s.applyDiscount);
  const holdOrder = useCartStore((s) => s.holdOrder);
  const openCustomModal = useCartStore((s) => s.openCustomModal);
  const openPaymentModal = useCartStore((s) => s.openPaymentModal);
  const pickupOrder = useCartStore((s) => s.pickupOrder);

  const [discountOpen, setDiscountOpen] = useState(false);
  const [val, setVal] = useState("");

  // Shift+D dispatches this event; the popover input autofocuses when it mounts.
  useEffect(() => {
    const openDiscount = () => setDiscountOpen(true);
    window.addEventListener("focus-discount", openDiscount);
    return () => window.removeEventListener("focus-discount", openDiscount);
  }, []);

  const empty = items.length === 0;

  const apply = () => {
    const n = Number.parseFloat(val);
    if (Number.isFinite(n) && n >= 0) applyDiscount(n);
    setVal("");
    setDiscountOpen(false);
  };

  return (
    <div className="shrink-0 space-y-2 border-t bg-surface-panel px-3 pb-3 pt-2 [@media(max-height:768px)]:space-y-1.5 [@media(max-height:768px)]:pb-2 [@media(max-height:768px)]:pt-1.5">
      {!pickupOrder && (
        <div className="grid grid-cols-3 gap-2">
          <Popover open={discountOpen} onOpenChange={setDiscountOpen}>
            <PopoverTrigger
              render={
                <Button
                  variant="outline"
                  className="h-control-dense gap-1.5 rounded-card text-meta font-semibold"
                  title="Discount (Shift+D)"
                />
              }
            >
              <BadgePercent className="size-4" /> Discount
              {discount > 0 && <span className="font-bold text-primary">−{formatINR(discount)}</span>}
            </PopoverTrigger>
            <PopoverContent align="start" side="top" sideOffset={8} className="w-64 gap-3 rounded-card">
              <div className="space-y-0.5">
                <div className="text-body font-semibold">Discount</div>
                <div className="text-meta text-muted-foreground">
                  Applied to this bill{discount > 0 ? ` · current ${formatINR(discount)}` : ""}.
                </div>
              </div>
              <div className="flex gap-2">
                <Input
                  autoFocus
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={val}
                  onChange={(e) => setVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") apply();
                  }}
                  placeholder="₹ amount"
                  className="h-control-dense text-body"
                />
                <Button onClick={apply} className="h-control-dense px-4">
                  Apply
                </Button>
              </div>
              {discount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="justify-start text-meta text-muted-foreground"
                  onClick={() => {
                    applyDiscount(0);
                    setDiscountOpen(false);
                  }}
                >
                  Remove discount
                </Button>
              )}
            </PopoverContent>
          </Popover>

          <Button
            variant="outline"
            onClick={holdOrder}
            disabled={empty}
            className="h-control-dense gap-1.5 rounded-card text-meta font-semibold"
            title={empty ? "Add items to hold" : "Hold bill (F4)"}
          >
            <Pause className="size-4" /> Hold
          </Button>

          <Button
            variant="outline"
            onClick={openCustomModal}
            className="h-control-dense gap-1.5 rounded-card text-meta font-semibold"
            title="Custom item (Shift+X)"
          >
            <Plus className="size-4" /> Custom
          </Button>
        </div>
      )}

      <Button
        onClick={openPaymentModal}
        disabled={empty}
        className="h-14 w-full gap-2 rounded-card text-section font-bold [@media(max-height:768px)]:h-12"
        title={empty ? "Add items to pay" : "Pay (F9)"}
      >
        {empty ? "Add items to pay" : pickupOrder ? "Collect" : "Pay"}
        {!empty && (
          <Kbd className="ml-1 border-primary-foreground/30 bg-primary-foreground/15 text-primary-foreground">F9</Kbd>
        )}
      </Button>
    </div>
  );
}
