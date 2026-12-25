import { round2 } from "@/lib/receipt/tax";
import type { CartItem, CheckoutOrderItem } from "@/types";

/**
 * Map one cart line to the `POST /api/orders` payload.
 *
 * The backend mirrors no client trusts: it rounds the price to paise, derives
 * units from a positive weight (loose lines) or the quantity (default 1), and
 * rejects any lineTotal that drifts from `round2(price × units)`. Persisted
 * carts can hold stale lines, so the payload is always rebuilt with the
 * backend's own math instead of the lineTotal stored in the cart.
 */
export function toCheckoutOrderItem(item: CartItem): CheckoutOrderItem {
  const price = round2(item.price);
  const weight = Number(item.weight);
  const hasWeight = Number.isFinite(weight) && weight > 0;
  let quantity = hasWeight ? null : (item.quantity ?? null);
  // Same units the backend derives from the sent payload (routes/orders.ts lineQty):
  // a positive weight wins, then the quantity, then 1.
  const units = hasWeight ? weight : Number(quantity ?? item.weight ?? 1);
  let lineTotal = Number.isFinite(units) ? round2(price * units) : item.lineTotal;

  // Legacy custom lines kept quantity 1 while their lineTotal covered the qty
  // typed into the description ("0.5 kg" at ₹120/kg = ₹60). Honour the money the
  // cashier saw by sending the implied quantity instead of silently re-pricing.
  if (
    item.isCustom &&
    !hasWeight &&
    units > 0 &&
    price > 0 &&
    Math.round(item.lineTotal * 100) !== Math.round(lineTotal * 100)
  ) {
    const implied = Math.round((item.lineTotal / price) * 1e6) / 1e6;
    if (implied > 0) {
      quantity = implied;
      lineTotal = round2(price * implied);
    }
  }

  return {
    shopProductId: item.isCustom ? null : (item.productId ?? null),
    name: item.name,
    price,
    unit: item.unit || "pcs",
    quantity,
    weight: hasWeight ? weight : null,
    lineTotal,
    isCustom: item.isCustom,
    costPrice: item.costPrice ?? null,
    category: item.category ?? null,
  };
}
