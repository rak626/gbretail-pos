"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/components/confirm-dialog";
import { useOfflineBlock } from "@/hooks/useOfflineBlock";
import {
  fetchOnlineOrders,
  money,
  updateOnlineOrderStatus,
  type OnlineOrder,
} from "@/lib/onlineApi";
import { errorMessage } from "@/lib/userFacingError";
import { cn } from "@/lib/utils";

const LIMIT = 30;

const STATUS_FILTERS = [
  "all",
  "pending",
  "confirmed",
  "packed",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;

const STATUS_LABEL: Record<string, string> = {
  pending: "New",
  confirmed: "Confirmed",
  packed: "Packed",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  completed: "Completed",
};

function statusClass(status: string): string {
  switch (status) {
    case "pending":
      return "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400";
    case "confirmed":
      return "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-400";
    case "packed":
      return "border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-400";
    case "out_for_delivery":
      return "border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400";
    case "delivered":
      return "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
    case "cancelled":
      return "border-destructive/40 bg-destructive/10 text-destructive";
    default:
      return "";
  }
}

function nextActions(order: OnlineOrder): Array<{ label: string; status: string; danger?: boolean }> {
  switch (order.status) {
    case "pending":
      return [
        { label: "Confirm", status: "confirmed" },
        { label: "Cancel", status: "cancelled", danger: true },
      ];
    case "confirmed":
      return [
        { label: "Mark packed", status: "packed" },
        { label: "Cancel", status: "cancelled", danger: true },
      ];
    case "packed":
      return order.fulfilment === "pickup"
        ? [{ label: "Handed over", status: "delivered" }]
        : [
            { label: "Out for delivery", status: "out_for_delivery" },
            { label: "Mark delivered", status: "delivered" },
          ];
    case "out_for_delivery":
      return [{ label: "Mark delivered", status: "delivered" }];
    default:
      return [];
  }
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function OnlineOrdersPage() {
  const { confirm } = useConfirm();
  const { offline, block, reason } = useOfflineBlock();

  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      else {
        setLoading(true);
        setOrders([]);
      }
      setError(null);
      try {
        const res = await fetchOnlineOrders({
          status: status === "all" ? undefined : status,
          search: search.trim() || undefined,
          cursor,
          limit: LIMIT,
        });
        setOrders((prev) => (cursor ? [...prev, ...res.orders] : res.orders));
        setNextCursor(res.nextCursor);
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [status, search],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function move(order: OnlineOrder, next: string) {
    if (await block()) return;
    if (next === "cancelled") {
      const ok = await confirm({
        title: `Cancel ${order.orderNumber}?`,
        description: "Stock is returned to the fulfilment shop and the customer's totals are reversed.",
        confirmText: "Cancel order",
        danger: true,
      });
      if (!ok) return;
    }
    setBusyId(order.id);
    setError(null);
    try {
      const res = await updateOnlineOrderStatus(order.id, next);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? res.order : o)));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Online orders</h1>
          <p className="text-sm text-muted-foreground">
            Web orders fulfilled from the default shop. Offline bills are not listed here.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={loading ? "animate-spin" : ""} /> Refresh
        </Button>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <CardTitle className="text-base">Orders</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(searchInput);
              }}
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Order no., phone or name"
                  className="h-9 w-64 pl-8"
                />
              </div>
              <Button type="submit" variant="outline" size="sm">
                Search
              </Button>
            </form>
            <div className="flex flex-wrap gap-1">
              {STATUS_FILTERS.map((s) => (
                <Button
                  key={s}
                  size="sm"
                  variant={status === s ? "default" : "outline"}
                  onClick={() => setStatus(s)}
                >
                  {s === "all" ? "All" : STATUS_LABEL[s] ?? s}
                </Button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {error && <p className="text-sm text-destructive">{error}</p>}
          {loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading orders…</p>
          ) : orders.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No online orders match.</p>
          ) : (
            orders.map((order) => {
              const customerName = order.customer?.name ?? order.onlineUser?.name ?? "Customer";
              const phone = order.deliveryPhone ?? order.customer?.phone ?? order.onlineUser?.phone;
              const actions = nextActions(order);
              return (
                <div key={order.id} className="rounded-lg border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold">{order.orderNumber}</span>
                        <Badge variant="outline" className={cn(statusClass(order.status))}>
                          {STATUS_LABEL[order.status] ?? order.status}
                        </Badge>
                        {order.fulfilment && (
                          <Badge variant="secondary">
                            {order.fulfilment === "pickup" ? "Pickup" : "Delivery"}
                          </Badge>
                        )}
                        <Badge variant="secondary">
                          {order.paymentMethod === "upi" ? "UPI" : "Cash / COD"}
                        </Badge>
                      </div>
                      <div className="mt-1 text-sm">
                        {customerName}
                        {phone ? <span className="text-muted-foreground"> · {phone}</span> : null}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatWhen(order.createdAt)}
                        {order.handledByUser ? ` · handled by ${order.handledByUser.name}` : ""}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-semibold tabular-nums">₹{money(order.total)}</div>
                      <div className="text-xs text-muted-foreground">
                        {order.items.length} item{order.items.length === 1 ? "" : "s"}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid gap-2 text-sm md:grid-cols-2">
                    <div className="space-y-1">
                      {order.items.map((it) => (
                        <div key={it.id} className="flex justify-between gap-3">
                          <span className="truncate">
                            {it.name}
                            <span className="text-muted-foreground">
                              {" "}
                              × {it.weight != null && Number(it.weight) > 0 ? `${it.weight} kg` : it.quantity}
                            </span>
                          </span>
                          <span className="tabular-nums text-muted-foreground">₹{money(it.lineTotal)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1 text-muted-foreground">
                      {order.deliveryAddress && <div>Deliver to: {order.deliveryAddress}</div>}
                      {order.notes && <div>Note: {order.notes}</div>}
                    </div>
                  </div>

                  {actions.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {actions.map((a) => (
                        <Button
                          key={a.status}
                          size="sm"
                          variant={a.danger ? "outline" : "default"}
                          className={a.danger ? "text-destructive" : undefined}
                          disabled={busyId === order.id || offline}
                          title={offline ? reason : undefined}
                          onClick={() => void move(order, a.status)}
                        >
                          {busyId === order.id ? "Working…" : a.label}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {nextCursor && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" disabled={loadingMore} onClick={() => void load(nextCursor)}>
                {loadingMore ? "Loading…" : "Load more"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
