// Brand-level online admin API. Online pricing and orders are separate from
// every offline shop; the backend enforces the roles, this is just transport.
import { apiClient } from "@/lib/apiClient";

/** Prisma Decimal fields arrive as strings over JSON. */
export type DecimalLike = string | number | null;

export function num(v: DecimalLike | undefined | null): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function money(v: DecimalLike | undefined | null): string {
  return num(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export type OnlineShopOption = { id: string; code: string; name: string; city: string | null };

export type OnlineSetting = {
  id: string;
  isEnabled: boolean;
  defaultShopId: string | null;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  codEnabled: boolean;
  upiEnabled: boolean;
  deliveryFee: DecimalLike;
  freeDeliveryAbove: DecimalLike;
  minOrderAmount: DecimalLike;
  onlineNote: string | null;
  avgPrepMinutes: number | null;
  updatedAt: string;
};

export type OnlineMasterProduct = {
  id: string;
  name: string;
  category: string;
  brand?: string | null;
  barcode?: string | null;
  is_loose: boolean;
  unit: string;
  basePrice?: DecimalLike;
  ratePerKg?: DecimalLike;
  imageUrl?: string | null;
  isActive: boolean;
};

export type OnlineListingStock = {
  shopProductId: string;
  stockQuantity: number;
  lowStockThreshold: number;
  isEnabled: boolean;
};

export type OnlineListing = {
  id: string;
  masterProductId: string;
  isEnabled: boolean;
  price: DecimalLike;
  ratePerKg: DecimalLike;
  imageUrl: string | null;
  description: string | null;
  updatedAt: string;
  masterProduct: OnlineMasterProduct;
  /** Stock at the fulfilment shop; null when the product is not stocked there. */
  stock: OnlineListingStock | null;
};

export type OnlineListingPage = {
  listings: OnlineListing[];
  total: number;
  page: number;
  limit: number;
  fulfilmentShopId: string | null;
  counts: { total: number; enabled: number; inStock: number; outOfStock: number };
  categories: string[];
};

export type OnlineOrderItem = {
  id: string;
  name: string;
  price: DecimalLike;
  unit: string;
  quantity: DecimalLike;
  weight: DecimalLike;
  lineTotal: DecimalLike;
  shopProductId: string | null;
  isCustom: boolean;
};

export type OnlineOrder = {
  id: string;
  orderNumber: string;
  total: DecimalLike;
  discount: DecimalLike;
  paymentMethod: string;
  status: string;
  fulfilment: string | null;
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  notes: string | null;
  orderDate: string;
  createdAt: string;
  items: OnlineOrderItem[];
  customer: { id: string; name: string; phone: string | null } | null;
  onlineUser: { id: string; name: string; phone: string | null } | null;
  handledByUser: { id: string; name: string } | null;
};

export type OnlineStaff = {
  id: string;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  createdAt: string;
};

export type OnlineSummary = {
  pendingOrders: number;
  inProgressOrders: number;
  deliveredToday: number;
  listingTotal: number;
  listingEnabled: number;
  lowStock: number;
};

type Params = Record<string, string | number | null | undefined>;

export const fetchOnlineSettings = () =>
  apiClient.get<{ setting: OnlineSetting; shops: OnlineShopOption[] }>("/api/online/settings");

export const updateOnlineSettings = (patch: Record<string, unknown>) =>
  apiClient.patch<{ setting: OnlineSetting }>("/api/online/settings", patch);

export const fetchOnlineListings = (params?: Params) =>
  apiClient.get<OnlineListingPage>("/api/online/listings", params);

export const createOnlineListing = (body: Record<string, unknown>) =>
  apiClient.post<{ listing: OnlineListing }>("/api/online/listings", body);

export const updateOnlineListing = (id: string, body: Record<string, unknown>) =>
  apiClient.patch<{ listing: OnlineListing }>(`/api/online/listings/${id}`, body);

export const deleteOnlineListing = (id: string) =>
  apiClient.delete<{ success: boolean }>(`/api/online/listings/${id}`);

export const fetchOnlineOrders = (params?: Params) =>
  apiClient.get<{ orders: OnlineOrder[]; nextCursor: string | null }>("/api/online/orders", params);

export const updateOnlineOrderStatus = (id: string, status: string) =>
  apiClient.patch<{ order: OnlineOrder }>(`/api/online/orders/${id}/status`, { status });

export const fetchOnlineStaff = () => apiClient.get<{ staff: OnlineStaff[] }>("/api/online/staff");

export const createOnlineStaff = (body: { name: string; email: string; password: string }) =>
  apiClient.post<{ staff: OnlineStaff }>("/api/online/staff", body);

export const updateOnlineStaff = (id: string, body: Record<string, unknown>) =>
  apiClient.patch<{ staff: OnlineStaff }>(`/api/online/staff/${id}`, body);

export const deleteOnlineStaff = (id: string) =>
  apiClient.delete<{ staff: { id: string } }>(`/api/online/staff/${id}`);

export const fetchOnlineSummary = () =>
  apiClient.get<{ summary: OnlineSummary; setting: OnlineSetting }>("/api/online/summary");
