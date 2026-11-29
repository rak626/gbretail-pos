import type { Order } from "@/types";
import { db, type OrderQueueItem } from "@/db/database";
import { ApiError, apiClient } from "@/lib/apiClient";
import { generateId } from "@/lib/utils";

const OFFLINE_ORDER_PREFIX = "offline-";

export type OfflineOrderPayload = {
  items: unknown[];
  total: number;
  discount?: number;
  paymentMethod: string;
  splitCash?: number;
  splitUpi?: number;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  creditDays?: number;
  customDays?: number;
  counterId?: string;
  shopId?: string;
};

/** Network/5xx failures are replayable; 4xx are business rejections and are final. */
export function isReplayableError(e: unknown): boolean {
  return !(e instanceof ApiError) || e.status === 0 || e.status >= 500;
}

/** Synthetic order number so staff have a reference for a queued bill. */
function queueOrderNumber(prefix: string): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `Q-${yyyy}${mm}${dd}-${prefix}`;
}

/** Persist a failed order for replay, returning a draft result for the UI. */
export async function queueOrder(
  payload: OfflineOrderPayload,
  idempotencyKey: string,
  error: unknown
): Promise<Order> {
  const queueItem: OrderQueueItem = {
    id: `${OFFLINE_ORDER_PREFIX}${generateId()}`,
    payload,
    idempotencyKey,
    createdAt: Date.now(),
    synced: false,
    attempts: 0,
    lastError: error instanceof Error ? error.message : "Network error",
  };
  try {
    await db.ordersQueue.add(queueItem);
    console.warn("[orders] queued offline for replay:", queueItem.id, queueItem.idempotencyKey);
  } catch (dbErr) {
    console.error("[orders] failed to persist offline queue:", dbErr);
  }
  return {
    id: queueItem.id,
    orderNumber: queueOrderNumber(queueItem.id.slice(-8)),
    status: "queued",
    total: payload.total,
    items: payload.items,
    customerId: payload.customerId,
    _queued: true,
  } as unknown as Order;
}

/** Called after a successful request so a previously queued bill stops retrying. */
export async function markQueuedSynced(idempotencyKey: string): Promise<void> {
  try {
    // idempotencyKey is not a Dexie index — filter instead of where(), which throws.
    const queued = await db.ordersQueue.filter((item) => item.idempotencyKey === idempotencyKey).first();
    if (queued) {
      await db.ordersQueue.update(queued.id, { synced: true, lastError: null });
    }
  } catch {
    // best-effort
  }
}

/** Replay all unsynced orders. Returns { synced, failed, total }. */
export async function syncQueuedOrders(): Promise<{ synced: number; failed: number; total: number }> {
  const unsynced = await db.ordersQueue.filter((item) => !item.synced).sortBy("createdAt");
  let synced = 0;
  let failed = 0;

  for (const item of unsynced) {
    item.attempts += 1;
    try {
      await apiClient.post<{ order: Order }>("/api/orders", item.payload, {
        headers: { "Idempotency-Key": item.idempotencyKey },
      });
      await db.ordersQueue.update(item.id, { synced: true, lastError: null });
      synced += 1;
    } catch (e) {
      if (isReplayableError(e)) {
        // Still offline — leave queued for the next attempt.
        await db.ordersQueue.update(item.id, {
          attempts: item.attempts,
          lastError: e instanceof Error ? e.message : "Network error",
        });
      } else {
        // Business-logic rejection (4xx) will not succeed on retry — stop replaying.
        await db.ordersQueue.update(item.id, {
          synced: true,
          lastError: e instanceof Error ? e.message : "Rejected by server",
        });
        console.warn("[orders] offline queue item rejected by server (not retrying):", item.id, item.lastError);
      }
      failed += 1;
    }
  }

  return { synced, failed, total: unsynced.length };
}

/** Count of unsynced offline orders (for the UI badge). */
export async function getQueuedOrdersCount(): Promise<number> {
  return db.ordersQueue.filter((item) => !item.synced).count();
}
