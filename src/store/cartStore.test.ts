import { beforeEach, describe, expect, it } from "vitest";
import { useCartStore } from "./cartStore";
import type { Order } from "@/types";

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
