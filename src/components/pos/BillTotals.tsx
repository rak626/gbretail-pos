"use client";

import { useCartStore } from "@/store/cartStore";
import { useAuthStore } from "@/store/authStore";
import { computeGst, round2, roundBillTotal } from "@/lib/receipt/tax";
import { formatINR } from "@/lib/format";

function Row({ label, value, tone }: { label: string; value: string; tone?: "primary" }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${tone === "primary" ? "text-primary" : ""}`}>
      <dt className="min-w-0 truncate">{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}

/** Bill summary: line items, discount, inclusive GST, round-off and grand total. */
export function BillTotals() {
  const items = useCartStore((s) => s.items);
  const discount = useCartStore((s) => s.discount);
  const pickupOrder = useCartStore((s) => s.pickupOrder);
  const shop = useAuthStore((s) => s.shop);

  const subtotal = round2(items.reduce((sum, item) => sum + item.lineTotal, 0));
  const net = round2(Math.max(0, subtotal - discount));
  const grand = pickupOrder ? net : roundBillTotal(net);
  const roundOff = round2(grand - net);
  const gstRate = Number(shop?.gstRate ?? 0) || 0;
  const gstActive = !pickupOrder && shop?.gstEnabled === true && gstRate > 0;
  const gstTax = gstActive ? computeGst(grand, gstRate).tax : 0;
  const count = items.reduce((n, item) => n + (item.weight ? 1 : item.quantity || 1), 0);

  // An empty bill shows the empty state in the list; a ₹0.00 totals block
  // underneath it is just chrome eating the space items will need.
  if (items.length === 0) return null;

  return (
    <div className="shrink-0 border-t bg-surface-panel px-3 py-2 [@media(max-height:768px)]:py-1">
      <dl className="space-y-0.5 text-meta text-muted-foreground">
        <Row label={`Subtotal · ${count} ${count === 1 ? "item" : "items"}`} value={formatINR(subtotal)} />
        {discount > 0 && <Row label="Discount" value={`−${formatINR(discount)}`} tone="primary" />}
        {gstActive && <Row label={`GST (${gstRate}% incl. in total)`} value={formatINR(gstTax)} />}
        {roundOff !== 0 && (
          <Row label="Round-off" value={`${roundOff > 0 ? "+" : "−"}${formatINR(Math.abs(roundOff))}`} />
        )}
      </dl>
      <div className="mt-1.5 flex items-baseline justify-between gap-3 border-t border-border/60 pt-1.5">
        <span className="text-body font-semibold">Grand total</span>
        <span className="text-total font-black tracking-tight tabular-nums">{formatINR(grand)}</span>
      </div>
    </div>
  );
}
