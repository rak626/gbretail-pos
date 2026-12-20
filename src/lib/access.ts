// Path-level access map for the POS UI. The backend is the real authority;
// this only keeps navigation and client-side bounces consistent for every role.
import { isOnlineRole } from "./roles";

function under(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

// Old flat URLs still exist while the nested tree rolls out; map them to the
// equivalent new path so permissions stay identical during the transition.
function normalizeLegacy(pathname: string): string {
  if (under(pathname, "/inventory")) return pathname.replace("/inventory", "/catalogue/offline");
  if (pathname === "/orders" || (pathname.startsWith("/orders/") && !under(pathname, "/orders/online") && !under(pathname, "/orders/offline"))) {
    return pathname.replace("/orders", "/orders/offline");
  }
  if (under(pathname, "/customers") && !under(pathname, "/customers/online") && !under(pathname, "/customers/offline")) {
    return pathname.replace("/customers", "/customers/offline");
  }
  if (under(pathname, "/users") && !under(pathname, "/users/online") && !under(pathname, "/users/offline")) {
    return pathname.replace("/users", "/users/offline");
  }
  if (under(pathname, "/analytics") && !under(pathname, "/analytics/online") && !under(pathname, "/analytics/offline")) {
    return pathname.replace("/analytics", "/analytics/offline");
  }
  if (under(pathname, "/storefront")) return pathname.replace("/storefront", "/admin/storefront");
  if (under(pathname, "/online")) {
    if (under(pathname, "/online/listings")) return pathname.replace("/online/listings", "/catalogue/online");
    if (under(pathname, "/online/orders")) return pathname.replace("/online/orders", "/orders/online");
    if (under(pathname, "/online/settings")) return pathname.replace("/online/settings", "/admin/storefront");
    return "/online";
  }
  return pathname;
}

export function homePath(role: string | null | undefined): string {
  if (role === "SUPER_ADMIN") return "/admin";
  if (role === "ONLINE_STAFF") return "/orders/online";
  if (role === "ONLINE_OWNER") return "/admin/storefront";
  return "/";
}

export function canAccessPath(role: string | null | undefined, pathname: string): boolean {
  if (!role) return false;
  const p = normalizeLegacy(pathname.split("?")[0] ?? "");

  if (role === "SUPER_ADMIN") {
    if (p === "/") return false;
    const offlineOrders = under(p, "/orders/offline") || (under(p, "/orders") && !under(p, "/orders/online"));
    if (offlineOrders || under(p, "/catalogue/offline")) return false;
    return true;
  }

  if (isOnlineRole(role)) {
    if (under(p, "/orders/online") || under(p, "/catalogue/online")) return true;
    if (role === "ONLINE_OWNER" && (under(p, "/admin/storefront") || under(p, "/customers/online") || under(p, "/analytics/online"))) return true;
    // Legacy /online/* paths redirect into the nested tree.
    if (under(p, "/online")) return true;
    return false;
  }

  // Offline shop roles never enter the online business.
  if (
    under(p, "/orders/online") ||
    under(p, "/catalogue/online") ||
    under(p, "/customers/online") ||
    under(p, "/analytics/online") ||
    under(p, "/users/online") ||
    under(p, "/admin/storefront") ||
    under(p, "/storefront") ||
    under(p, "/online")
  ) {
    return false;
  }

  if (role === "SHOP_OWNER") return true;

  if (role === "STAFF") {
    if (p === "/" || under(p, "/ledger")) return true;
    if (under(p, "/orders/offline") || (under(p, "/orders") && !under(p, "/orders/online"))) return true;
    if (under(p, "/catalogue/offline")) return true;
    return false;
  }

  return false;
}

