"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { fetchStockAlerts, markStockAlertRead, type StockAlert } from "@/lib/api";
import { inventoryCapabilities, type Role } from "@/lib/inventoryPermissions";
import { useAuthStore } from "@/store/authStore";
import { useCatalogStore } from "@/store/catalogStore";

const MAX_ALERTS = 10;

export default function StockAlertBell() {
  const user = useAuthStore((s) => s.user);
  const pathname = usePathname();
  const [alerts, setAlerts] = useState<StockAlert[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);

  // Backend denies /api/stock-alerts to SUPER_ADMIN, even though the capability
  // helper reports view: true for them. Shop roles are the only bell audience.
  const shopRole = user?.role === "SHOP_OWNER" || user?.role === "STAFF";
  const canViewInventory = shopRole
    ? inventoryCapabilities(user.role as Role, Boolean(user.canManageInventory)).view
    : false;

  useEffect(() => {
    if (!shopRole) return;
    const controller = new AbortController();
    let active = true;
    fetchStockAlerts({ signal: controller.signal })
      .then((data) => {
        if (!active) return;
        setAlerts(data.alerts.slice(0, MAX_ALERTS));
        setUnread(data.unread);
      })
      .catch((error: unknown) => {
        if (!active || (error instanceof Error && error.name === "AbortError")) return;
        setAlerts([]);
        setUnread(0);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [shopRole, pathname, revision]);

  // invalidate() marks the catalog stale after a stock mutation — refresh the
  // bell then, with no polling loop.
  useEffect(() => {
    return useCatalogStore.subscribe((state, prev) => {
      if (state.isStale && !prev.isStale) setRevision((r) => r + 1);
    });
  }, []);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    const pending = alerts.filter((a) => !a.read);
    if (!pending.length) return;
    setAlerts((prev) => prev.map((a) => (a.read ? a : { ...a, read: true })));
    setUnread((n) => Math.max(0, n - pending.length));
    for (const alert of pending) {
      void markStockAlertRead(alert.id).catch(() => {});
    }
  };

  if (!shopRole) return null;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="relative text-muted-foreground hover:text-foreground hover:bg-muted"
            aria-label={unread > 0 ? `Low stock alerts, ${unread} unread` : "Low stock alerts"}
          >
            <Bell className="w-4 h-4" />
            {unread > 0 && (
              <Badge className="absolute -top-1 -right-1 h-4 min-w-4 px-0.5 text-[10px] tabular-nums">
                {unread}
              </Badge>
            )}
          </Button>
        }
      />
      <PopoverContent align="end" className="w-80 p-0">
        <PopoverHeader className="gap-0 border-b p-3">
          <PopoverTitle>Low stock</PopoverTitle>
        </PopoverHeader>
        <div className="max-h-72 overflow-y-auto p-2">
          {alerts.length === 0 ? (
            <p className="p-3 text-center text-muted-foreground">No low-stock alerts</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {alerts.map((alert) => (
                <li key={alert.id} className="rounded-md px-2 py-1.5 text-xs hover:bg-muted">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{alert.nameSnapshot}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {alert.stockQuantity} / {alert.threshold} {alert.unit}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {canViewInventory && (
          <div className="border-t p-2">
            <Link href="/inventory" className="block rounded-md px-2 py-1.5 text-sm text-primary hover:bg-muted">
              Inventory
            </Link>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
