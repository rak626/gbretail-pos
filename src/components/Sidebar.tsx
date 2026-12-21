"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSidebarStore } from "@/store/sidebarStore";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import BrandLogo from "@/components/BrandLogo";
import {
  ShoppingCart,
  Receipt,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  BookOpen,
  BarChart3,
  Users,
  Settings,
  Shield,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { canAccessPath } from "@/lib/access";

type NavSection = {
  label: string;
  icon: React.ElementType;
  /** Candidate targets; the first one this role can open wins. */
  hrefs: string[];
  /** Shared prefix for the active state (both channels highlight one entry). */
  match: string;
  roles?: string[];
};

const SECTIONS: NavSection[] = [
  { label: "Billing", hrefs: ["/"], match: "/", icon: ShoppingCart },
  { label: "Catalogue", hrefs: ["/catalogue/offline", "/catalogue/online"], match: "/catalogue", icon: LayoutDashboard },
  { label: "Orders", hrefs: ["/orders/offline", "/orders/online"], match: "/orders", icon: Receipt },
  { label: "Customers", hrefs: ["/customers/offline", "/customers/online"], match: "/customers", icon: Users },
  { label: "Users", hrefs: ["/users/offline", "/users/online"], match: "/users", icon: Users },
  { label: "Analytics", hrefs: ["/analytics/offline", "/analytics/online"], match: "/analytics", icon: BarChart3 },
  { label: "Khata", hrefs: ["/ledger"], match: "/ledger", icon: BookOpen },
  { label: "Admin", hrefs: ["/admin", "/admin/storefront"], match: "/admin", icon: Shield, roles: ["SUPER_ADMIN"] },
  { label: "Settings", hrefs: ["/settings"], match: "/settings", icon: Settings, roles: ["SHOP_OWNER"] },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { collapsed, mobileOpen, closeMobile, toggleCollapsed } = useSidebarStore();
  const user = useAuthStore((s) => s.user);

  const allowed = (href: string) => {
    if (!canAccessPath(user?.role, href)) return false;
    if (user?.role === "STAFF" && href === "/catalogue/offline" && !(user as any)?.canManageInventory) return false;
    return true;
  };

  // Flat sidebar: one entry per section, pointing at the channel this role can
  // open first. Channel switching stays inside the section's tab strip.
  const sections = SECTIONS.flatMap((s) => {
    if (s.roles && !s.roles.includes(user?.role ?? "")) return [];
    const href = s.hrefs.find(allowed);
    return href ? [{ ...s, href }] : [];
  });

  const isActive = (match: string) => {
    if (match === "/") return pathname === "/";
    return pathname === match || pathname.startsWith(`${match}/`);
  };

  const linkClass = (active: boolean, extra?: string) =>
    cn(
      "flex items-center gap-3 rounded-lg text-sm font-medium transition-colors",
      active
        ? "bg-primary text-primary-foreground shadow-sm"
        : "text-muted-foreground hover:bg-muted hover:text-foreground",
      extra,
    );

  const nav = (isCollapsed: boolean, onNavigate?: () => void) => (
    <>
      {sections.map((section) => {
        const Icon = section.icon;
        return (
          <Link
            key={section.label}
            href={section.href}
            onClick={onNavigate}
            title={isCollapsed ? section.label : undefined}
            className={linkClass(isActive(section.match), cn("px-3 py-2.5", isCollapsed && "justify-center px-2"))}
          >
            <Icon className="w-5 h-5 shrink-0" />
            {!isCollapsed && <span className="truncate">{section.label}</span>}
          </Link>
        );
      })}
    </>
  );

  // Desktop sidebar
  const desktop = (
    <aside
      className={cn(
        "hidden md:flex shrink-0 flex-col bg-card border-r transition-all duration-300 ease-in-out overflow-hidden",
        collapsed ? "w-16" : "w-55"
      )}
    >
      <nav className="flex-1 flex flex-col gap-1 p-2 pt-3 overflow-y-auto">
        {nav(collapsed)}
      </nav>

      <div className="p-2 border-t">
        <Button
          variant="ghost"
          size="sm"
          onClick={toggleCollapsed}
          className={cn(
            "w-full flex items-center gap-2 text-muted-foreground hover:text-foreground",
            collapsed ? "justify-center px-0" : "justify-start"
          )}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand" : "Collapse"}
        >
          {collapsed ? (
            <PanelLeftOpen className="w-5 h-5" />
          ) : (
            <>
              <PanelLeftClose className="w-5 h-5" />
              <span className="text-xs">Collapse</span>
            </>
          )}
        </Button>
      </div>
    </aside>
  );

  // Mobile drawer
  const mobile = mobileOpen ? (
    <div className="fixed inset-0 z-50 flex md:hidden">
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm"
        onClick={closeMobile}
        aria-hidden="true"
      />
      <aside className="relative flex w-65 shrink-0 flex-col bg-card border-r shadow-xl animate-in slide-in-from-left">
        <div className="h-16 flex items-center justify-between px-3 border-b shrink-0">
          <BrandLogo />
          <Button variant="ghost" size="icon-sm" onClick={closeMobile} aria-label="Close">
            <X className="w-5 h-5" />
          </Button>
        </div>
        <nav className="flex-1 flex flex-col gap-1 p-3 overflow-y-auto">
          {nav(false, closeMobile)}
        </nav>
        <div className="p-3 border-t text-[11px] text-muted-foreground">
          Fast Billing • Happy Customers
        </div>
      </aside>
    </div>
  ) : null;

  return (
    <>
      {desktop}
      {mobile}
    </>
  );
}
