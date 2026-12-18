// Client-side capability matrix for the shop inventory screen.
// UX only — the backend enforces the same rules on every route.

/** Values stored on User.role / JWT. */
export type Role = "SUPER_ADMIN" | "SHOP_OWNER" | "STAFF" | "ONLINE_OWNER" | "ONLINE_STAFF";

export type InventoryCapabilities = {
  /** May open the inventory screen at all. */
  view: boolean;
  /** May apply signed stock corrections (POST /api/shop-products/:id/stock). */
  adjustStock: boolean;
  /** May enable a master product at the shop. */
  enable: boolean;
  /** Price, cost, low-stock threshold, online flags, batches and soft delete. */
  manage: boolean;
};

export function inventoryCapabilities(role: Role, canManageInventory: boolean): InventoryCapabilities {
  if (role === "SHOP_OWNER") {
    return { view: true, adjustStock: true, enable: true, manage: true };
  }
  if (role === "STAFF" && canManageInventory) {
    return { view: true, adjustStock: true, enable: true, manage: false };
  }
  // SUPER_ADMIN manages the platform master catalog elsewhere; shop inventory
  // is read-only. Everyone else (including STAFF without the grant) is denied.
  if (role === "SUPER_ADMIN") {
    return { view: true, adjustStock: false, enable: false, manage: false };
  }
  return { view: false, adjustStock: false, enable: false, manage: false };
}
