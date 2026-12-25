import { beforeEach, describe, expect, it } from "vitest";
import { useCartStore } from "./cartStore";
import type { CartItem, Order } from "@/types";

function cartLine(overrides: Partial<CartItem> = {}): CartItem {
  return {
    productId: "p1",
    name: "Sugar",
    price: 40,
    unit: "pcs",
    quantity: 1,
    lineTotal: 40,
    isCustom: false,
    ...overrides,
  };
}

function pickupOrder(): Order {
  return {
    id: "ord-online-1",
    orderNumber: "ORD-ONLINE-1",
    status: "pending",
    channel: "online",
    total: 240,
    discount: 0,
    paymentMethod: "cash",
    createdAt: "2026-12-02T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z",
    items: [
      {
        id: "item-1",
        // The backend OrderItem exposes only shopProductId — no legacy productId.
        shopProductId: "sp1",
        name: "Basmati Rice",
        price: 120,
        unit: "kg",
        quantity: 2,
        lineTotal: 240,
        isCustom: false,
        costPrice: 70,
        category: "Grains",
      },
    ],
  };
}

describe("updateQty / updateWeight rounding", () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
    useCartStore.setState({ items: [] });
  });

  it("rounds qty lineTotal to paise for fractional prices", () => {
    useCartStore.getState().addItem(cartLine({ price: 19.99, lineTotal: 19.99 }));

    useCartStore.getState().updateQty(0, 3);

    expect(useCartStore.getState().items[0]?.lineTotal).toBe(59.97);
  });

  it("rounds weight lineTotal to paise", () => {
    useCartStore.getState().addItem(cartLine({ price: 10.1, lineTotal: 10.1 }));

    useCartStore.getState().updateWeight(0, 3);

    expect(useCartStore.getState().items[0]).toMatchObject({ weight: 3, lineTotal: 30.3 });
  });
});

describe("loadPickupOrder", () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
  });

  it("restores the cart item id from the backend shopProductId", () => {
    const loaded = useCartStore.getState().loadPickupOrder(pickupOrder());

    expect(loaded).toBe(true);
    const items = useCartStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      productId: "sp1",
      name: "Basmati Rice",
      quantity: 2,
      isCustom: false,
    });
    expect(useCartStore.getState().pickupOrder?.id).toBe("ord-online-1");
  });
});
