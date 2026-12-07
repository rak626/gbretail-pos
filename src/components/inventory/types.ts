"use client";

import type { ProductStockFilter, ProductSortBy } from "@/lib/api";
import type { Product } from "@/db/database";
import type { InventoryCapabilities } from "@/lib/inventoryPermissions";

export type { ProductStockFilter, ProductSortBy };
export type { Product, InventoryCapabilities };

export type InventoryTab = "catalog" | "add" | "low";

/** Editable shop-level fields. Master product fields are platform-owned. */
export type ShopProductForm = {
  shopPrice: string;
  ratePerKg: string;
  costPrice: string;
  lowStockThreshold: string;
  shopBarcode: string;
  isOnline: boolean;
  onlinePrice: string;
};

export function emptyShopProductForm(): ShopProductForm {
  return {
    shopPrice: "",
    ratePerKg: "",
    costPrice: "0",
    lowStockThreshold: "10",
    shopBarcode: "",
    isOnline: false,
    onlinePrice: "",
  };
}

export const SORT_OPTIONS: Array<{ value: ProductSortBy; label: string }> = [
  { value: "name", label: "Name A–Z" },
  { value: "stock", label: "Stock: low first" },
  { value: "price", label: "Price: low first" },
  { value: "category", label: "Category" },
  { value: "recent", label: "Recently updated" },
];

export const STOCK_FILTERS: Array<{ value: ProductStockFilter; label: string }> = [
  { value: "all", label: "All stock" },
  { value: "low", label: "Low" },
];
