import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMemoryTokenStore } from "./apiClient";
import * as adminApi from "./adminApi";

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

describe("adminApi", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", BASE);
    setMemoryTokenStore({ getState: () => ({ accessToken: "test-token" }) });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("fetches shops from GET /api/shops", async () => {
    const shops = [{ id: "s1", name: "Shop One" }];
    const spy = spyFetch({ shops });

    await expect(adminApi.fetchShops()).resolves.toEqual({ shops });
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/shops`, method: "GET", body: undefined });
  });

  it("fetches counters without a query when no shop is given", async () => {
    const counters = [{ id: "c1", shopId: "s1", name: "Counter 1", isActive: true }];
    const spy = spyFetch({ counters });

    await expect(adminApi.fetchCounters()).resolves.toEqual({ counters });
    expect(lastCall(spy).url).toBe(`${BASE}/api/counters`);
  });

  it("fetches one shop's counters with a shopId query", async () => {
    const spy = spyFetch({ counters: [] });

    await adminApi.fetchCounters("s1");
    expect(lastCall(spy).url).toBe(`${BASE}/api/counters?shopId=s1`);
  });

  it("fetches users from GET /api/users", async () => {
    const users = [{ id: "u1", email: "a@b.c" }];
    const spy = spyFetch({ users });

    await expect(adminApi.fetchUsers()).resolves.toEqual({ users });
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/users`, method: "GET", body: undefined });
  });

  it("fetches a single shop from GET /api/shops/:id", async () => {
    const shop = { id: "s1", receiptName: "Original" };
    const spy = spyFetch({ shop });

    await expect(adminApi.fetchShop("s1")).resolves.toEqual(shop);
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/shops/s1`, method: "GET", body: undefined });
  });

  it("creates a shop with POST /api/shops", async () => {
    const spy = spyFetch({ shop: { id: "s2" } });
    const payload = { name: "New Shop", address: null };

    await adminApi.createShop(payload);
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/shops`, method: "POST", body: payload });
  });

  it("updates a shop with PATCH /api/shops/:id and returns the shop", async () => {
    const shop = { id: "s1", receiptName: "Updated" };
    const spy = spyFetch({ shop });
    const payload = { receiptName: "Updated" };

    await expect(adminApi.updateShop("s1", payload)).resolves.toEqual(shop);
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/shops/s1`, method: "PATCH", body: payload });
  });

  it("deletes a shop with DELETE /api/shops/:id", async () => {
    const spy = spyFetch({ ok: true });

    await adminApi.deleteShop("s1");
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/shops/s1`, method: "DELETE", body: undefined });
  });

  it("creates a counter with POST /api/counters and an empty body", async () => {
    const spy = spyFetch({ counter: { id: "c2" } });

    await adminApi.createCounter();
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/counters`, method: "POST", body: {} });
  });

  it("deletes a counter with DELETE /api/counters/:id", async () => {
    const spy = spyFetch({ ok: true });

    await adminApi.deleteCounter("c1");
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/counters/c1`, method: "DELETE", body: undefined });
  });

  it("creates a user with POST /api/users", async () => {
    const spy = spyFetch({ user: { id: "u2" } });
    const payload = { email: "new@b.c", password: "secret", name: "New", role: "STAFF" };

    await adminApi.createUser(payload);
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/users`, method: "POST", body: payload });
  });

  it("updates a user with PATCH /api/users/:id", async () => {
    const spy = spyFetch({ ok: true });
    const payload = { counterId: "c1" };

    await adminApi.updateUser("u1", payload);
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/users/u1`, method: "PATCH", body: payload });
  });

  it("deletes a user with DELETE /api/users/:id", async () => {
    const spy = spyFetch({ ok: true });

    await adminApi.deleteUser("u1");
    expect(lastCall(spy)).toEqual({ url: `${BASE}/api/users/u1`, method: "DELETE", body: undefined });
  });
});
