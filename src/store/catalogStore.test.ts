import { describe, it, expect, vi, beforeEach } from "vitest";
import { useCatalogStore } from "./catalogStore";
import type { Product, ShopProduct } from "@/types";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, fetchShopProductsPaged: vi.fn() };
});
vi.mock("@/db/database", () => ({
  db: {
    products: {
      clear: vi.fn(async () => {}),
      bulkAdd: vi.fn(async () => {}),
      toArray: vi.fn(async () => []),
      where: vi.fn(() => ({ equals: vi.fn(() => ({ toArray: vi.fn(async () => []) })) })),
    },
  },
}));

import { fetchShopProductsPaged } from "@/lib/api";
import { db } from "@/db/database";

function makeShopProduct(id: string): ShopProduct {
  const masterProduct = {
    id: `mp-${id}`,
    name: `Product ${id}`,
    category: "Grains",
    brand: null,
    barcode: `barcode-${id}`,
    is_loose: false,
    unit: "kg",
    basePrice: 100,
    ratePerKg: 50,
    imageUrl: "https://example.com/p.png",
    preset_weights: [1, 5],
    preset_prices: [100, 480],
    isActive: true,
    deletedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  return {
    id,
    shopId: "shop-1",
    masterProductId: masterProduct.id,
    masterProduct,
    isEnabled: true,
    shopPrice: 120,
    costPrice: 80,
    stockQuantity: 25,
    lowStockThreshold: 10,
    shopBarcode: null,
    isOnline: false,
    onlinePrice: null,
    deletedAt: null,
    createdAt: masterProduct.createdAt,
    updatedAt: masterProduct.updatedAt,
  };
}

function pageResponse(rows: ShopProduct[], page: number, total: number) {
  return { shopProducts: rows, total, page, limit: 200 };
}

describe("catalogStore", () => {
  beforeEach(() => {
    useCatalogStore.setState({ products: [], loaded: false, loading: false, error: "", shopId: null, cachedAt: null, isStale: false });
    vi.mocked(fetchShopProductsPaged).mockReset();
    vi.mocked(db.products.clear).mockClear();
    vi.mocked(db.products.bulkAdd).mockClear();
    vi.mocked(db.products.toArray).mockReset().mockResolvedValue([]);
    vi.mocked(db.products.where).mockReset().mockReturnValue({
      equals: vi.fn(() => ({ toArray: vi.fn(async () => []) })),
    } as unknown as ReturnType<typeof db.products.where>);
  });

  it("pages shop products until a short page and caches them keyed by shop product id", async () => {
    vi.mocked(fetchShopProductsPaged)
      .mockResolvedValueOnce(pageResponse(Array.from({ length: 200 }, (_, i) => makeShopProduct(`sp${i}`)), 1, 250))
      .mockResolvedValueOnce(pageResponse(Array.from({ length: 50 }, (_, i) => makeShopProduct(`q${i}`)), 2, 250));

    await useCatalogStore.getState().loadCatalog();

    expect(fetchShopProductsPaged).toHaveBeenNthCalledWith(1, { limit: 200, page: 1 });
    expect(fetchShopProductsPaged).toHaveBeenNthCalledWith(2, { limit: 200, page: 2 });
    const products = useCatalogStore.getState().products;
    expect(products).toHaveLength(250);
    expect(products[0]).toMatchObject({
      id: "sp0",
      name: "Product sp0",
      price: 120,
      shopId: "shop-1",
      stockQuantity: 25,
      lowStockThreshold: 10,
    });
    expect(typeof products[0]?.cachedAt).toBe("number");
    expect(useCatalogStore.getState().loaded).toBe(true);
    expect(db.products.bulkAdd).toHaveBeenCalledWith(products);
  });

  it("invalidate() forces refetch", async () => {
    vi.mocked(fetchShopProductsPaged).mockResolvedValue(pageResponse([], 1, 0));
    await useCatalogStore.getState().loadCatalog();
    expect(fetchShopProductsPaged).toHaveBeenCalledTimes(1);
    await useCatalogStore.getState().loadCatalog();
    expect(fetchShopProductsPaged).toHaveBeenCalledTimes(1);
    useCatalogStore.getState().invalidate();
    await useCatalogStore.getState().loadCatalog();
    expect(fetchShopProductsPaged).toHaveBeenCalledTimes(2);
  });

  it("offline fallback serves the Dexie cache for the active shop", async () => {
    const cached: Product = {
      id: "sp-cached",
      name: "Cached Product",
      category: "Grains",
      is_loose: false,
      costPrice: 50,
      price: 60,
      shopId: "shop-1",
      cachedAt: Date.now(),
    };
    const equals = vi.fn(() => ({ toArray: vi.fn(async () => [cached]) }));
    vi.mocked(db.products.where).mockReturnValue({ equals } as unknown as ReturnType<typeof db.products.where>);
    vi.mocked(fetchShopProductsPaged).mockRejectedValue(new Error("offline"));

    await useCatalogStore.getState().loadCatalog(false, "shop-1");

    expect(db.products.where).toHaveBeenCalledWith("shopId");
    expect(equals).toHaveBeenCalledWith("shop-1");
    expect(db.products.toArray).not.toHaveBeenCalled();
    expect(useCatalogStore.getState().products).toEqual([cached]);
    expect(useCatalogStore.getState().loaded).toBe(true);
    expect(useCatalogStore.getState().error).toBe("");
    expect(useCatalogStore.getState().isStale).toBe(false);
  });

  it("offline fallback excludes cached rows from another shop", async () => {
    const inShop: Product = { id: "sp-mine", name: "Mine", category: "Grains", is_loose: false, costPrice: 10, price: 20, shopId: "shop-1", cachedAt: Date.now() };
    const otherShop: Product = { id: "sp-other", name: "Other", category: "Grains", is_loose: false, costPrice: 10, price: 20, shopId: "shop-2", cachedAt: Date.now() };
    const equals = vi.fn(() => ({ toArray: vi.fn(async () => [inShop]) }));
    vi.mocked(db.products.where).mockReturnValue({ equals } as unknown as ReturnType<typeof db.products.where>);
    vi.mocked(db.products.toArray).mockResolvedValue([inShop, otherShop]);
    vi.mocked(fetchShopProductsPaged).mockRejectedValue(new Error("offline"));

    await useCatalogStore.getState().loadCatalog(false, "shop-1");

    expect(equals).toHaveBeenCalledWith("shop-1");
    expect(useCatalogStore.getState().products).toEqual([inShop]);
    expect(useCatalogStore.getState().products).not.toContainEqual(otherShop);
    expect(db.products.toArray).not.toHaveBeenCalled();
  });
});
