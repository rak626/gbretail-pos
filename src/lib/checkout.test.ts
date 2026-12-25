import { describe, expect, it } from "vitest";
import { toCheckoutOrderItem } from "@/lib/checkout";
import type { CartItem } from "@/types";

function cartLine(over: Partial<CartItem>): CartItem {
  return {
    name: "Item",
    price: 10,
    unit: "pcs",
    quantity: 1,
    lineTotal: 10,
    isCustom: false,
    ...over,
  };
}

describe("toCheckoutOrderItem", () => {
  it("rebuilds a stale packed lineTotal from price × quantity", () => {
    const line = toCheckoutOrderItem(cartLine({ price: 40, quantity: 2, lineTotal: 79 }));
    expect(line).toMatchObject({ price: 40, quantity: 2, weight: null, lineTotal: 80 });
  });

  it("prefers a positive weight over quantity and sends a null quantity", () => {
    const line = toCheckoutOrderItem(cartLine({ price: 30, quantity: 0, weight: 4, lineTotal: 100 }));
    expect(line).toMatchObject({ quantity: null, weight: 4, lineTotal: 120 });
  });

  it("rounds the price to paise before multiplying, like the backend", () => {
    // 29.995 rounds to 30.00 server-side; the raw price × 4 would drift.
    const line = toCheckoutOrderItem(cartLine({ price: 29.995, quantity: 4, lineTotal: 119.98 }));
    expect(line.price).toBe(30);
    expect(line.lineTotal).toBe(120);
  });

  it("uses the backend's EPSILON rounding at half-paise boundaries", () => {
    // 0.01 × 14.5 = 0.145: a bare Math.round(x * 100) gives 0.14, the backend 0.15.
    const line = toCheckoutOrderItem(cartLine({ price: 0.01, weight: 14.5, quantity: 0, lineTotal: 0.14 }));
    expect(line.lineTotal).toBe(0.15);
  });

  it("keeps a consistent custom line untouched", () => {
    const line = toCheckoutOrderItem(cartLine({ isCustom: true, price: 120, quantity: 0.5, lineTotal: 60 }));
    expect(line).toMatchObject({ shopProductId: null, quantity: 0.5, lineTotal: 60 });
  });

  it("honours the displayed money of a legacy custom line by sending the implied quantity", () => {
    // Old CustomItemModal stored quantity 1 but lineTotal = price × typed qty.
    const line = toCheckoutOrderItem(cartLine({ isCustom: true, price: 120, quantity: 1, lineTotal: 60 }));
    expect(line.quantity).toBe(0.5);
    expect(line.lineTotal).toBe(60);
  });
});
