// Human role labels — API/DB values stay UPPER_SNAKE, display never shows them.
// All UI (badges, tooltips, drawers, denied copy) must use roleLabel().

export function roleLabel(role?: string | null): string {
  if (role === "SHOP_OWNER") return "Shop Owner";
  if (role === "SUPER_ADMIN") return "Super Admin";
  if (role === "STAFF") return "Staff";
  if (role === "ONLINE_OWNER") return "Online Owner";
  if (role === "ONLINE_STAFF") return "Online Staff";
  return role ?? "—";
}

/** Brand-level online team: no shop, no counter, separate from shop staff. */
export function isOnlineRole(role?: string | null): boolean {
  return role === "ONLINE_OWNER" || role === "ONLINE_STAFF";
}

export function isOnlineOwner(role?: string | null): boolean {
  return role === "ONLINE_OWNER";
}
