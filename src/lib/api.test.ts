import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMemoryTokenStore } from "./apiClient";
import type { MasterProduct, ShopProduct } from "@/types";
import * as api from "./api";

const { invalidate } = vi.hoisted(() => ({ invalidate: vi.fn() }));
vi.mock("@/store/catalogStore", () => ({
  useCatalogStore: { getState: () => ({ invalidate }) },
}));

const BASE = "http://localhost:4000";

function jsonResponse(data: unknown) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

/** Captures real apiClient traffic so tests assert the URL/method/body the app emits. */
function spyFetch(data: unknown) {
  const spy = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse(data));
  vi.stubGlobal("fetch", spy);
  return spy;
}

function lastCall(spy: ReturnType<typeof spyFetch>) {
  const call = spy.mock.calls.at(-1)!;
  const init = call[1] ?? {};
  return {
    url: call[0],
    method: init.method,
    body: init.body ? JSON.parse(String(init.body)) : undefined,
  };
}

function makeShopProduct(overrides: Partial<ShopProduct> = {}): ShopProduct {
  const masterProduct: MasterProduct = {
    id: "mp1",
    name: "Basmati Rice",
    category: "Grains",
    brand: "BrandA",
    barcode: "890123",
    is_loose: true,
    unit: "kg",
    basePrice: 100,
    ratePerKg: 60,
    imageUrl: "https://example.com/rice.png",
    preset_weights: [1, 5],
    preset_prices: [100, 480],
    isActive: true,
    deletedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  return {
    id: "sp1",
    shopId: "shop1",
    masterProductId: masterProduct.id,
    masterProduct,
    isEnabled: true,
    shopPrice: 120,
    costPrice: 80,
    stockQuantity: 12,
    lowStockThreshold: 4,
    shopBarcode: null,
    isOnline: false,
    onlinePrice: null,
    deletedAt: null,
    createdAt: masterProduct.createdAt,
    updatedAt: masterProduct.updatedAt,
    ...overrides,
  };
}

describe("shop-product API layer", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", BASE);
    setMemoryTokenStore({ getState: () => ({ accessToken: "test-token" }) });
    invalidate.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("pages shop products from GET /api/shop-products with server-side filters", async () => {
    const shopProduct = makeShopProduct();
    const spy = spyFetch({ shopProducts: [shopProduct], total: 1, page: 2, limit: 10 });

    const res = await api.fetchShopProductsPaged({ search: "rice", category: "Grains", page: 2, limit: 10, stock: "low" });

    expect(res).toEqual({ shopProducts: [shopProduct], total: 1, page: 2, limit: 10 });
    expect(lastCall(spy)).toEqual({
      url: `${BASE}/api/shop-products?search=rice&category=Grains&limit=10&page=2&stock=low`,
      method: "GET",
      body: undefined,
    });
  });

  it("fetches shop-wide meta from GET /api/shop-products/meta", async () => {
    const meta = { total: 10, low: 2, out: 1, categories: ["Grains"] };
    const spy = spyFetch(meta);

    await expect(api.fetchShopProductsMeta()).resolves.toEqual(meta);
    expect(lastCall(spy).url).toBe(`${BASE}/api/shop-products/meta`);
  });

  it("adjusts stock with a signed delta on POST /api/shop-products/:id/stock", async () => {
    const shopProduct = makeShopProduct({ stockQuantity: 9 });
    const spy = spyFetch({ shopProduct });

    const res = await api.adjustStock("sp1", -3);

    expect(res).toEqual({ shopProduct });
    expect(lastCall(spy)).toEqual({
      url: `${BASE}/api/shop-products/sp1/stock`,
      method: "POST",
      body: { delta: -3 },
    });
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it("propagates stock-adjustment errors without invalidating the catalog", async () => {
    const spy = vi.fn(async () => new Response(JSON.stringify({ error: "Insufficient stock", code: "VALIDATION" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", spy);

    await expect(api.adjustStock("sp1", -99)).rejects.toMatchObject({ status: 400, code: "VALIDATION" });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("invalidates the catalog after enabling, updating and deleting shop products", async () => {
    const shopProduct = makeShopProduct();

    const enableSpy = spyFetch({ shopProduct });
    await expect(api.enableShopProduct({ masterProductId: "mp1" })).resolves.toEqual({ shopProduct });
    expect(lastCall(enableSpy)).toEqual({
      url: `${BASE}/api/shop-products`,
      method: "POST",
      body: { masterProductId: "mp1" },
    });
    expect(invalidate).toHaveBeenCalledTimes(1);

    const updateSpy = spyFetch({ shopProduct });
    await expect(api.updateShopProduct("sp1", { isEnabled: false })).resolves.toEqual({ shopProduct });
    expect(lastCall(updateSpy)).toEqual({
      url: `${BASE}/api/shop-products/sp1`,
      method: "PATCH",
      body: { isEnabled: false },
    });
    expect(invalidate).toHaveBeenCalledTimes(2);

    const deleteSpy = spyFetch({ success: true });
    await expect(api.deleteShopProduct("sp1")).resolves.toEqual({ success: true });
    expect(lastCall(deleteSpy)).toEqual({
      url: `${BASE}/api/shop-products/sp1`,
      method: "DELETE",
      body: undefined,
    });
    expect(invalidate).toHaveBeenCalledTimes(3);
  });

  it("propagates shop-product mutation errors without invalidating the catalog", async () => {
    const spy = vi.fn(async () => new Response(JSON.stringify({ error: "Forbidden", code: "FORBIDDEN" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", spy);

    await expect(api.deleteShopProduct("sp1")).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("omits the stock filter when it is 'all'", async () => {
    const spy = spyFetch({ shopProducts: [], total: 0, page: 1, limit: 10 });

    await api.fetchShopProductsPaged({ stock: "all", limit: 10 });

    expect(lastCall(spy).url).toBe(`${BASE}/api/shop-products?limit=10`);
  });

  it("forwards the caller's abort signal to the request", async () => {
    const controller = new AbortController();
    controller.abort();
    const spy = spyFetch({ alerts: [], unread: 0 });

    await api.fetchStockAlerts({ signal: controller.signal });

    expect((spy.mock.calls.at(-1)?.[1]?.signal as AbortSignal).aborted).toBe(true);
  });

  it("fetches stock alerts and marks one read", async () => {
    const alerts: api.StockAlert[] = [{
      id: "a1",
      shopId: "shop1",
      shopProductId: "sp1",
      nameSnapshot: "Basmati Rice",
      stockQuantity: 2,
      threshold: 4,
      unit: "kg",
      resolvedAt: null,
      createdAt: "2026-01-02T00:00:00.000Z",
      read: false,
    }];
    const listSpy = spyFetch({ alerts, unread: 1 });

    await expect(api.fetchStockAlerts()).resolves.toEqual({ alerts, unread: 1 });
    expect(lastCall(listSpy)).toEqual({ url: `${BASE}/api/stock-alerts`, method: "GET", body: undefined });

    const readSpy = spyFetch({ success: true });
    await expect(api.markStockAlertRead("a1")).resolves.toEqual({ success: true });
    expect(lastCall(readSpy)).toEqual({ url: `${BASE}/api/stock-alerts/a1/read`, method: "POST", body: undefined });
  });

  it("uses the shop-product batch endpoints", async () => {
    const batch = {
      id: "b1",
      shopProductId: "sp1",
      shopProduct: makeShopProduct(),
      batchNo: "B1",
      expiryDate: null,
      mrp: null,
      costPrice: 80,
      quantity: 5,
      receivedAt: "2026-01-02T00:00:00.000Z",
      deletedAt: null,
      createdAt: "2026-01-02T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    };
    const listSpy = spyFetch({ batches: [batch] });

    await expect(api.fetchShopProductBatches({ shopProductId: "sp1" })).resolves.toEqual({ batches: [batch] });
    expect(lastCall(listSpy).url).toBe(`${BASE}/api/shop-products/batches?shopProductId=sp1&activeOnly=1`);

    const payload = { shopProductId: "sp1", batchNo: "B1", expiryDate: null, mrp: null, costPrice: 80, quantity: 5 };
    const postSpy = spyFetch({ batch });
    await expect(api.createShopProductBatch(payload)).resolves.toEqual(batch);
    expect(lastCall(postSpy)).toEqual({
      url: `${BASE}/api/shop-products/batches`,
      method: "POST",
      body: payload,
    });
  });

  it("forwards shopRatePerKg in POST and PATCH bodies for loose products", async () => {
    const enableSpy = spyFetch({ shopProduct: makeShopProduct({ shopRatePerKg: 75 }) });

    await api.enableShopProduct({ masterProductId: "mp1", shopRatePerKg: 75 });

    expect(lastCall(enableSpy)).toEqual({
      url: `${BASE}/api/shop-products`,
      method: "POST",
      body: { masterProductId: "mp1", shopRatePerKg: 75 },
    });

    const updateSpy = spyFetch({ shopProduct: makeShopProduct({ shopRatePerKg: null }) });

    await api.updateShopProduct("sp1", { shopRatePerKg: null });

    expect(lastCall(updateSpy)).toEqual({
      url: `${BASE}/api/shop-products/sp1`,
      method: "PATCH",
      body: { shopRatePerKg: null },
    });
  });

  it("toBillingProduct maps every billing field from the shop product", async () => {
    const sp = makeShopProduct();

    const product = api.toBillingProduct(sp);

    expect(product).toMatchObject({
      id: "sp1",
      name: "Basmati Rice",
      unit: "kg",
      category: "Grains",
      is_loose: true,
      rate_per_kg: 60,
      price: 120,
      costPrice: 80,
      preset_weights: [1, 5],
      preset_prices: [100, 480],
      imageUrl: "https://example.com/rice.png",
      stockQuantity: 12,
      lowStockThreshold: 4,
      shopId: "shop1",
    });
    expect(typeof product.cachedAt).toBe("number");
    expect(product.cachedAt).toBeGreaterThan(0);

    const fallback = api.toBillingProduct(makeShopProduct({ shopPrice: null }));
    expect(fallback.price).toBe(100);
  });

  it("toBillingProduct prefers the shop per-kg rate over the master rate", async () => {
    const overridden = api.toBillingProduct(makeShopProduct({ shopRatePerKg: 75 }));
    expect(overridden.rate_per_kg).toBe(75);

    const masterRate = api.toBillingProduct(makeShopProduct({ shopRatePerKg: null }));
    expect(masterRate.rate_per_kg).toBe(60);
  });

});
