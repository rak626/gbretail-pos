"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ErrorMessage } from "@/components/ui/error-message";
import { StatCard } from "@/components/ui/stat-card";
import { fetchOnlineSummary, type OnlineSetting, type OnlineSummary } from "@/lib/onlineApi";
import { errorMessage } from "@/lib/userFacingError";
import { useAuthStore } from "@/store/authStore";
import { isOnlineOwner } from "@/lib/roles";
import { AlertTriangle, CheckCircle2, Clock, Globe, Package, RefreshCw, ShoppingBag } from "lucide-react";

export default function OnlineDashboardPage() {
  const user = useAuthStore((s) => s.user);
  // The platform admin configures the storefront but does not handle orders.
  const isSuper = user?.role === "SUPER_ADMIN";
  const [summary, setSummary] = useState<OnlineSummary | null>(null);
  const [setting, setSetting] = useState<OnlineSetting | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchOnlineSummary();
      setSummary(data.summary);
      setSetting(data.setting);
    } catch (e) {
      setError(errorMessage(e, "Failed to load the online dashboard"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex-1 overflow-auto p-4 pb-6">
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-semibold flex items-center gap-2">
            <Globe className="w-4 h-4 text-primary" /> Online
          </h1>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className="w-4 h-4" /> Refresh
          </Button>
        </div>

        <ErrorMessage message={error} />

        <div className={isSuper ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 md:grid-cols-5 gap-2"}>
          {!isSuper && (
            <>
              <StatCard label="Pending orders" value={summary?.pendingOrders ?? "—"} icon={Clock} />
              <StatCard label="In progress" value={summary?.inProgressOrders ?? "—"} icon={ShoppingBag} />
              <StatCard label="Delivered today" value={summary?.deliveredToday ?? "—"} icon={CheckCircle2} />
            </>
          )}
          <StatCard label="Online products" value={summary ? `${summary.listingEnabled}/${summary.listingTotal}` : "—"} icon={Package} />
          <StatCard
            label="Low stock"
            value={summary?.lowStock ?? "—"}
            icon={AlertTriangle}
            iconBg={summary?.lowStock ? "bg-amber-500/10 border-amber-500/20 text-amber-600" : undefined}
          />
        </div>

        <Card>
          <CardHeader className="py-2 border-b">
            <CardTitle className="text-sm">Store status</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant={setting?.isEnabled ? "default" : "secondary"}>
                {setting?.isEnabled ? "Online store open" : "Online store closed"}
              </Badge>
              {setting?.defaultShopId ? (
                <Badge variant="outline">Fulfilment shop set</Badge>
              ) : (
                <Badge variant="outline" className="text-amber-600 border-amber-500/40 gap-1">
                  <AlertTriangle className="w-3 h-3" /> No fulfilment shop
                </Badge>
              )}
              {setting?.deliveryEnabled && <Badge variant="outline">Delivery</Badge>}
              {setting?.pickupEnabled && <Badge variant="outline">Pickup</Badge>}
            </div>
            <p className="text-xs text-muted-foreground">
              Online pricing is separate from every offline shop. Orders are fulfilled from the default shop&apos;s stock.
            </p>
            <div className="flex flex-wrap gap-2">
              {!isSuper && (
                <Link href="/online/orders">
                  <Button size="sm" variant="outline">Orders</Button>
                </Link>
              )}
              <Link href="/online/listings">
                <Button size="sm" variant="outline">Catalog</Button>
              </Link>
              {(isOnlineOwner(user?.role) || isSuper) && (
                <>
                  <Link href="/online/settings">
                    <Button size="sm" variant="outline">Settings</Button>
                  </Link>
                  <Link href="/online/staff">
                    <Button size="sm" variant="outline">Team</Button>
                  </Link>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
