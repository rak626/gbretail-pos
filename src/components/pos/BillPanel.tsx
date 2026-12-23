"use client";

import { useCartStore } from "@/store/cartStore";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { clearCartWithUndo, removeItemWithUndo } from "@/lib/cartActions";
import { PackageCheck, PackageOpen, ScanLine, ShoppingBag, Volume2, VolumeX } from "lucide-react";
import CustomerSection from "@/components/CustomerSection";
import { PickupOrderButton } from "@/components/pos/PickupOrderDialog";
import { BillLine } from "@/components/pos/BillLine";
import { BillTotals } from "@/components/pos/BillTotals";
import { PayBar } from "@/components/pos/PayBar";

type BillPanelProps = {
  /** Index of the line to flash after a scan. */
  flashIndex?: number | null;
  scanMuted?: boolean;
  onToggleScanMuted?: () => void;
};

/** Bill rail: customer, lines, totals and pay actions in one panel. */
export default function BillPanel({ flashIndex = null, scanMuted = false, onToggleScanMuted }: BillPanelProps) {
  const items = useCartStore((s) => s.items);
  const updateQty = useCartStore((s) => s.updateQty);
  const openLooseEditModal = useCartStore((s) => s.openLooseEditModal);
  const pickupOrder = useCartStore((s) => s.pickupOrder);
  const hydrated = useHasHydrated();
  const displayItems = hydrated ? items : [];
  const isEmpty = displayItems.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-panel border bg-card">
      <div className="shrink-0 border-b bg-muted/20 p-2">
        <div className="grid grid-cols-[3fr_1fr] gap-2">
          <div className="min-w-0 rounded-card border bg-surface-raised">
            <CustomerSection compact hideScan />
          </div>
          <PickupOrderButton />
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between border-b px-3 py-2">
        <div className="flex items-center gap-2 text-body font-bold">
          <span className="flex size-7 items-center justify-center rounded-control bg-primary text-primary-foreground">
            <ShoppingBag className="size-3.5" />
          </span>
          Bill
          <Badge variant="secondary" className="rounded-full px-2 text-meta" suppressHydrationWarning>
            {displayItems.length}
          </Badge>
        </div>
        <div className="flex items-center gap-0.5">
          {onToggleScanMuted && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={scanMuted ? "Unmute scan sound" : "Mute scan sound"}
              aria-pressed={scanMuted}
              title={scanMuted ? "Unmute scan sound" : "Mute scan sound"}
              onClick={onToggleScanMuted}
              className="h-control-dense w-control-dense rounded-control text-muted-foreground"
            >
              {scanMuted ? <VolumeX /> : <Volume2 />}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              clearCartWithUndo();
              window.dispatchEvent(new CustomEvent("focus-search"));
            }}
            disabled={isEmpty}
            title="Clear bill (F8)"
            className="h-control-dense gap-1.5 rounded-control px-2 text-meta text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            Clear <Kbd className="hidden xl:inline-flex">F8</Kbd>
          </Button>
        </div>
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

      <div className="min-h-0 flex-1 overflow-y-auto">
        {isEmpty ? (
          <div className="flex h-full min-h-32 flex-col items-center justify-center gap-2 px-4 py-6 text-center">
            <div className="flex size-10 items-center justify-center rounded-card border border-dashed bg-muted/40">
              <PackageOpen className="size-5 text-muted-foreground/60" />
            </div>
            <div className="text-body font-semibold">No items</div>
            <div className="text-meta text-muted-foreground">Scan a barcode or search to add.</div>
            <span className="mt-1 inline-flex items-center gap-1 text-meta text-muted-foreground">
              <ScanLine className="size-3.5" /> Press <Kbd>F2</Kbd>
            </span>
          </div>
        ) : (
          displayItems.map((it, idx) => (
            <BillLine
              key={`${it.productId || it.name}-${idx}`}
              item={it}
              index={idx}
              onUpdateQty={updateQty}
              onLooseEdit={openLooseEditModal}
              onRemove={removeItemWithUndo}
              readOnly={!!pickupOrder}
              flash={flashIndex === idx}
            />
          ))
        )}
      </div>

      <BillTotals />
      <PayBar />
    </div>
  );
}
