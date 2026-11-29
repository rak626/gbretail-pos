import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiClient } from "@/lib/apiClient";
import { db } from "@/db/database";
import {
  getQueuedOrdersCount,
  isReplayableError,
  markQueuedSynced,
  queueOrder,
  syncQueuedOrders,
} from "./offlineQueue";
import { createOrder } from "@/lib/api";

const payload = {
  items: [{ productId: "p1", qty: 1 }],
  total: 100,
  paymentMethod: "cash",
};

describe("offline order queue", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await db.ordersQueue.clear();
  });

  it("classifies network failures as replayable but 4xx as final", () => {
    expect(isReplayableError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isReplayableError(new ApiError("bad", 503))).toBe(true);
    expect(isReplayableError(new ApiError("bad", 422))).toBe(false);
  });

  it("queues a network failure under the same Idempotency-Key", async () => {
    const result = await queueOrder(payload, "idem-1", new TypeError("offline"));

    expect((result as { _queued?: boolean })._queued).toBe(true);
    const [item] = await db.ordersQueue.toArray();
    expect(item!.idempotencyKey).toBe("idem-1");
    expect(item!.payload).toEqual(payload);
    expect(item!.synced).toBe(false);
    expect(item!.attempts).toBe(0);
    expect(await getQueuedOrdersCount()).toBe(1);
  });

  it("marks a queued item synced when a later request succeeds with the same key", async () => {
    await queueOrder(payload, "idem-2", new TypeError("offline"));
    await markQueuedSynced("idem-2");

    expect((await db.ordersQueue.toArray())[0]!.synced).toBe(true);
    expect(await getQueuedOrdersCount()).toBe(0);
  });

  it("replays with the original key and marks the item synced", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ order: {} });
    await queueOrder(payload, "idem-3", new TypeError("offline"));

    expect(await syncQueuedOrders()).toEqual({ synced: 1, failed: 0, total: 1 });
    expect(post).toHaveBeenCalledWith(
      "/api/orders",
      payload,
      { headers: { "Idempotency-Key": "idem-3" } }
    );
    expect((await db.ordersQueue.toArray())[0]!.synced).toBe(true);
  });

  it("keeps a network failure queued and increments attempts", async () => {
    vi.spyOn(apiClient, "post").mockRejectedValue(new TypeError("offline"));
    await queueOrder(payload, "idem-4", new TypeError("offline"));

    expect(await syncQueuedOrders()).toEqual({ synced: 0, failed: 1, total: 1 });
    const [item] = await db.ordersQueue.toArray();
    expect(item!.synced).toBe(false);
    expect(item!.attempts).toBe(1);
    expect(item!.lastError).toBe("offline");
  });

  it("marks a 4xx rejection synced on replay so it stops retrying", async () => {
    vi.spyOn(apiClient, "post").mockRejectedValue(new ApiError("invalid payload", 400));
    await queueOrder(payload, "idem-5", new TypeError("offline"));

    expect(await syncQueuedOrders()).toEqual({ synced: 0, failed: 1, total: 1 });
    const [item] = await db.ordersQueue.toArray();
    expect(item!.synced).toBe(true);
    expect(item!.lastError).toBe("invalid payload");
    expect(await getQueuedOrdersCount()).toBe(0);
  });

  it("routes a createOrder network error into the queue with the caller's key", async () => {
    vi.spyOn(apiClient, "post").mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await createOrder(payload, { idempotencyKey: "idem-6" });

    expect((result as { _queued?: boolean })._queued).toBe(true);
    expect((await db.ordersQueue.toArray())[0]!.idempotencyKey).toBe("idem-6");
  });

  it("does not queue a createOrder 4xx business rejection", async () => {
    vi.spyOn(apiClient, "post").mockRejectedValue(new ApiError("invalid", 422));

    await expect(createOrder(payload, { idempotencyKey: "idem-7" })).rejects.toBeInstanceOf(ApiError);
    expect(await getQueuedOrdersCount()).toBe(0);
  });
});
