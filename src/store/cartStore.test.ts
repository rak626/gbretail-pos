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

describe("addItem", () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
    useCartStore.setState({ items: [] });
  });

  it("merges repeated scans of the same SKU into one line", () => {
    useCartStore.getState().addItem(cartLine());
    useCartStore.getState().addItem(cartLine());

    const items = useCartStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ quantity: 2, lineTotal: 80 });
  });

  it("never merges loose lines", () => {
    useCartStore.getState().addItem(cartLine({ is_loose: true, quantity: 0, weight: 0.5, lineTotal: 20 }));
    useCartStore.getState().addItem(cartLine({ is_loose: true, quantity: 0, weight: 0.25, lineTotal: 10 }));

    const items = useCartStore.getState().items;
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ weight: 0.5, lineTotal: 20 });
    expect(items[1]).toMatchObject({ weight: 0.25, lineTotal: 10 });
  });

  it("never merges custom lines", () => {
    useCartStore.getState().addItem(cartLine({ productId: undefined, isCustom: true, unit: "job" }));
    useCartStore.getState().addItem(cartLine({ productId: undefined, isCustom: true, unit: "job" }));

    expect(useCartStore.getState().items).toHaveLength(2);
  });
});

describe("updateQty", () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
    useCartStore.setState({ items: [] });
  });

  it("keeps untouched line identities so memoized rows skip re-rendering", () => {
    useCartStore.getState().addItem(cartLine());
    useCartStore.getState().addItem(cartLine({ productId: "p2", name: "Tea" }));
    const before = useCartStore.getState().items;

    useCartStore.getState().updateQty(0, 5);
    const after = useCartStore.getState().items;

    expect(after[0]).not.toBe(before[0]);
    expect(after[1]).toBe(before[1]);
  });
});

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

describe("clearCart undo", () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
    useCartStore.setState({ items: [], lastCleared: null });
  });

  it("restores the cleared bill", () => {
    useCartStore.getState().addItem(cartLine());
    useCartStore.getState().applyDiscount(5);
    useCartStore.getState().clearCart();
    expect(useCartStore.getState().items).toHaveLength(0);

    useCartStore.getState().undoClear();
    expect(useCartStore.getState().items).toHaveLength(1);
    expect(useCartStore.getState().discount).toBe(5);
    expect(useCartStore.getState().lastCleared).toBeNull();
  });
});

describe("removeItem undo", () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
    useCartStore.setState({ items: [] });
  });

  it("re-inserts a removed line at its original index", () => {
    useCartStore.getState().addItem(cartLine({ productId: "a", name: "A" }));
    useCartStore.getState().addItem(cartLine({ productId: "b", name: "B" }));
    const removed = useCartStore.getState().items[0]!;
    useCartStore.getState().removeItem(0);
    expect(useCartStore.getState().items.map((i) => i.name)).toEqual(["B"]);

    useCartStore.getState().restoreItem(removed, 0);
    expect(useCartStore.getState().items.map((i) => i.name)).toEqual(["A", "B"]);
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
