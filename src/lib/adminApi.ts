// Typed admin-domain API. All calls go through apiClient so auth, refresh and
// error handling stay in one place; app code imports from @/lib/api.
import { apiClient } from "@/lib/apiClient";

export type CounterRow = { id: string; shopId: string; name: string; isActive: boolean };
export type ShopRow = { id: string; code?: string | null; name: string; address?: string | null; isActive?: boolean };
export type UserRow = {
  id: string;
  shopId: string | null;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  counterId?: string | null;
  canManageInventory?: boolean;
};

export async function fetchShops<T = ShopRow>(): Promise<{ shops: T[] }> {
  return apiClient.get<{ shops: T[] }>("/api/shops");
}

export async function fetchShop<T = ShopRow>(id: string): Promise<T> {
  const { shop } = await apiClient.get<{ shop: T }>(`/api/shops/${id}`);
  return shop;
}

export async function fetchCounters<T = CounterRow>(shopId?: string): Promise<{ counters: T[] }> {
  return apiClient.get<{ counters: T[] }>("/api/counters", { shopId });
}

export async function fetchUsers<T = UserRow>(): Promise<{ users: T[] }> {
  return apiClient.get<{ users: T[] }>("/api/users");
}

export async function createShop<T = ShopRow>(payload: { name: string; address?: string | null }): Promise<T> {
  const { shop } = await apiClient.post<{ shop: T }>("/api/shops", payload);
  return shop;
}

export async function updateShop<T = ShopRow>(id: string, payload: Record<string, unknown>): Promise<T> {
  const { shop } = await apiClient.patch<{ shop: T }>(`/api/shops/${id}`, payload);
  return shop;
}

export async function deleteShop(id: string): Promise<void> {
  await apiClient.delete(`/api/shops/${id}`);
}

export async function createCounter(payload: Record<string, unknown> = {}): Promise<void> {
  await apiClient.post("/api/counters", payload);
}

export async function deleteCounter(id: string): Promise<void> {
  await apiClient.delete(`/api/counters/${id}`);
}

export async function createUser(payload: Record<string, unknown>): Promise<void> {
  await apiClient.post("/api/users", payload);
}

export async function updateUser(id: string, payload: Record<string, unknown>): Promise<void> {
  await apiClient.patch(`/api/users/${id}`, payload);
}

export async function deleteUser(id: string): Promise<void> {
  await apiClient.delete(`/api/users/${id}`);
}
