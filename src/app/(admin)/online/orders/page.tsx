"use client";

import PageContainer from "@/components/PageContainer";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useConfirm } from "@/components/confirm-dialog";
import { useOfflineBlock } from "@/hooks/useOfflineBlock";
import { fetchOnlineOrders, num, updateOnlineOrderStatus, type OnlineOrder } from "@/lib/onlineApi";
import { errorMessage } from "@/lib/userFacingError";
import { cn, formatINR } from "@/lib/utils";
import { Check, ChevronRight, Copy, CreditCard, Phone, Receipt, RefreshCw, Search, ShoppingBag, X } from "lucide-react";

const LIMIT = 30;

const STATUS_FILTERS = ["all", "pending", "confirmed", "packed", "out_for_delivery", "delivered", "cancelled"] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

const STATUS_LABEL: Record<string, string> = {
  pending: "New",
  confirmed: "Confirmed",
  packed: "Packed",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const PAY_DOT: Record<string, string> = {
  cod: "bg-emerald-500",
  upi: "bg-sky-500",
  cash: "bg-emerald-500",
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

function toDateInput(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function dayKey(iso: string) {
  return toDateInput(new Date(iso));
}

function dayLabel(key: string) {
  const today = toDateInput(new Date());
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (key === today) return "Today";
  if (key === toDateInput(y)) return "Yesterday";
  return new Date(`${key}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function timeOf(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}

/** "WEB-20261219-0001" -> { head: "WEB-20261219", tail: "0001" } */
function splitOrderNumber(n: string) {
  const parts = n.split("-");
  if (parts.length >= 2) return { head: parts.slice(0, -1).join("-"), tail: parts[parts.length - 1] };
  return { head: "", tail: n };
}

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

function customerOf(o: OnlineOrder) {
  const name = o.customer?.name ?? o.onlineUser?.name ?? "Customer";
  const phone = o.deliveryPhone ?? o.customer?.phone ?? o.onlineUser?.phone ?? null;
  return { name, phone };
}

function payLabel(method: string) {
  if (method === "upi") return "UPI";
  return "Cash / COD";
}

export default function OnlineOrdersPage() {
  const { confirm } = useConfirm();
  const { offline, block, reason } = useOfflineBlock();

  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<OnlineOrder | null>(null);
  const [copied, setCopied] = useState(false);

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

  const groups = useMemo(() => {
    const map = new Map<string, OnlineOrder[]>();
    for (const o of orders) {
      const k = dayKey(o.createdAt);
      const arr = map.get(k) ?? [];
      arr.push(o);
      map.set(k, arr);
    }
    return [...map.entries()];
  }, [orders]);

  const viewRevenue = useMemo(() => orders.reduce((s, o) => s + num(o.total), 0), [orders]);
  const activeFilters = (search.trim() ? 1 : 0) + (status !== "all" ? 1 : 0);

  function clearAll() {
    setSearchInput("");
    setSearch("");
    setStatus("all");
  }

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
      setSelectedOrder((cur) => (cur?.id === order.id ? res.order : cur));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  const copyOrderNumber = async (orderNumber: string) => {
    try {
      await navigator.clipboard.writeText(orderNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <>
      <PageContainer>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h1 className="flex items-center gap-1.5 text-base font-semibold">
              <Receipt className="h-4 w-4 text-primary" /> Online orders
            </h1>
            <Badge variant="secondary" className="rounded-full tabular-nums">
              {orders.length} loaded
            </Badge>
            {!loading && orders.length > 0 && (
              <span className="text-xs tabular-nums text-muted-foreground">
                This view: <span className="font-semibold text-foreground">{formatINR(viewRevenue)}</span>
              </span>
            )}
          </div>
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} /> Refresh
          </Button>
        </div>

        <Card className="border-primary/20 py-0 ring-1 ring-primary/5">
          <CardContent className="space-y-2.5 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <form
                className="flex min-w-0 flex-1 items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearch(searchInput);
                }}
              >
                <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg bg-muted/20 px-2.5 transition focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/30">
                  <Search className="h-4 w-4 shrink-0 text-primary" />
                  <span className="sr-only">Search online orders</span>
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Order no., phone or customer name"
                    className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
                    aria-label="Search online orders"
                  />
                  {searchInput && (
                    <button type="button" onClick={() => setSearchInput("")} className="shrink-0 text-muted-foreground hover:text-foreground" aria-label="Clear search">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </label>
                <Button type="submit" variant="outline" size="sm" className="h-9">
                  Search
                </Button>
              </form>

              <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
                <SelectTrigger size="sm" className="h-9 min-w-36" aria-label="Filter by status">
                  <SelectValue>{status === "all" ? "Status: All" : STATUS_LABEL[status] ?? status}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {STATUS_FILTERS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s === "all" ? "Status: All" : STATUS_LABEL[s] ?? s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {activeFilters > 0 && (
                <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={clearAll}>
                  <X className="h-3.5 w-3.5" /> Clear all
                </Button>
              )}
            </div>

            {(search.trim() || status !== "all") && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Search className="h-3 w-3" /> Showing:
                </span>
                {search.trim() && <Badge variant="secondary" className="text-[11px]">{search.trim()}</Badge>}
                {status !== "all" && <Badge variant="secondary" className="text-[11px]">{STATUS_LABEL[status] ?? status}</Badge>}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden py-0">
          <CardHeader className="flex flex-row items-center justify-between border-b px-4 py-2.5">
            <CardTitle className="text-[13px] font-semibold">
              Orders {loading && <span className="text-xs font-normal text-muted-foreground">loading…</span>}
            </CardTitle>
            {!loading && orders.length > 0 && (
              <span className="text-[11px] tabular-nums text-muted-foreground">{orders.length} loaded</span>
            )}
          </CardHeader>
          <CardContent className="p-0">
            {error ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-destructive">{error}</p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => void load()}>
                  Try again
                </Button>
              </div>
            ) : !loading && orders.length === 0 ? (
              <div className="p-12 text-center">
                <Receipt className="mx-auto h-8 w-8 text-muted-foreground/50" />
                <div className="mt-3 text-sm text-muted-foreground">
                  {activeFilters > 0 ? "No online orders match these filters." : "No online orders yet."}
                </div>
                {activeFilters > 0 && (
                  <Button variant="outline" size="sm" className="mt-3" onClick={clearAll}>
                    Clear all filters
                  </Button>
                )}
              </div>
            ) : (
              <>
                <div className="max-h-[62vh] overflow-auto">
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-52 text-[11px] font-semibold uppercase tracking-wider">Order No.</TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-wider">Items</TableHead>
                        <TableHead className="w-56 text-[11px] font-semibold uppercase tracking-wider">Customer</TableHead>
                        <TableHead className="w-28 text-[11px] font-semibold uppercase tracking-wider">Time</TableHead>
                        <TableHead className="w-24 text-[11px] font-semibold uppercase tracking-wider">Payment</TableHead>
                        <TableHead className="w-28 text-right text-[11px] font-semibold uppercase tracking-wider">Total</TableHead>
                        <TableHead className="w-8" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loading
                        ? Array.from({ length: 8 }).map((_, i) => (
                            <TableRow key={`sk-${i}`} className="hover:bg-transparent">
                              <TableCell colSpan={7}>
                                <div className="h-11 animate-pulse rounded-md bg-muted/60" />
                              </TableCell>
                            </TableRow>
                          ))
                        : groups.flatMap(([key, list]) => {
                            const dayTotal = list.reduce((s, o) => s + num(o.total), 0);
                            const header = (
                              <TableRow key={`day-${key}`} className="bg-muted/50 hover:bg-muted/50">
                                <TableCell colSpan={7} className="py-1.5">
                                  <div className="flex items-center gap-2 text-[11px]">
                                    <span className="font-bold text-foreground">{dayLabel(key)}</span>
                                    <span className="text-muted-foreground">
                                      {new Date(`${key}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                                    </span>
                                    <span className="text-muted-foreground">•</span>
                                    <span className="tabular-nums text-muted-foreground">
                                      {list.length} order{list.length === 1 ? "" : "s"}
                                    </span>
                                    <span className="ml-auto font-semibold tabular-nums text-foreground">{formatINR(dayTotal)}</span>
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                            const rows = list.map((o) => {
                              const full = o.orderNumber;
                              const { head, tail } = splitOrderNumber(full);
                              const { name, phone } = customerOf(o);
                              const firstItem = o.items[0]?.name ?? "—";
                              const extra = o.items.length > 1 ? ` +${o.items.length - 1} more` : "";
                              return (
                                <TableRow
                                  key={o.id}
                                  className="group cursor-pointer hover:bg-primary/4"
                                  onClick={() => {
                                    setSelectedOrder(o);
                                    setCopied(false);
                                  }}
                                  tabIndex={0}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") setSelectedOrder(o);
                                  }}
                                >
                                  <TableCell className="py-2.5" title={full}>
                                    <div className="flex items-center gap-1.5">
                                      <div className="min-w-0">
                                        <div className="font-mono text-[17px] font-bold leading-none tracking-tight tabular-nums">#{tail}</div>
                                        {head && <div className="mt-1 truncate font-mono text-[10px] leading-tight text-muted-foreground">{head}</div>}
                                      </div>
                                      <Badge variant="outline" className={cn("shrink-0 text-[10px]", statusClass(o.status))}>
                                        {STATUS_LABEL[o.status] ?? o.status}
                                      </Badge>
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-2.5">
                                    <div className="max-w-64 truncate text-[13px] font-medium leading-tight">
                                      {firstItem}
                                      <span className="font-normal text-muted-foreground">{extra}</span>
                                    </div>
                                    <div className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                                      {o.items.length} item{o.items.length === 1 ? "" : "s"} · {o.fulfilment === "pickup" ? "Pickup" : "Delivery"}
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-2.5">
                                    <div className="flex min-w-0 items-center gap-2">
                                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-[10px] font-bold text-primary">
                                        {initials(name)}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="truncate text-[13px] font-medium leading-tight">{name}</div>
                                        {phone && <div className="font-mono text-[11px] tabular-nums text-muted-foreground">{phone}</div>}
                                      </div>
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-2.5">
                                    <div className="text-[13px] font-semibold leading-tight tabular-nums">{timeOf(o.createdAt)}</div>
                                  </TableCell>
                                  <TableCell className="py-2.5">
                                    <span className="inline-flex items-center gap-1.5 text-[13px]">
                                      <span className={cn("h-2 w-2 shrink-0 rounded-full", PAY_DOT[o.paymentMethod] ?? "bg-muted-foreground")} />
                                      {payLabel(o.paymentMethod)}
                                    </span>
                                  </TableCell>
                                  <TableCell className="py-2.5 text-right">
                                    <span className="text-[15px] font-bold tabular-nums">{formatINR(num(o.total))}</span>
                                  </TableCell>
                                  <TableCell className="py-2.5 pr-3">
                                    <ChevronRight className="h-4 w-4 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />
                                  </TableCell>
                                </TableRow>
                              );
                            });
                            return [header, ...rows];
                          })}
                    </TableBody>
                  </Table>
                </div>
                <div className="flex items-center justify-between border-t bg-muted/20 px-4 py-2.5">
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {orders.length} order{orders.length === 1 ? "" : "s"} loaded ·{" "}
                    <span className="font-semibold text-foreground">{formatINR(viewRevenue)}</span> on screen
                  </span>
                  {nextCursor ? (
                    <Button variant="outline" size="sm" className="h-8" disabled={loadingMore} onClick={() => void load(nextCursor)}>
                      {loadingMore ? "Loading…" : "Load more"}
                    </Button>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">End of list</span>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </PageContainer>

      <Drawer open={!!selectedOrder} onOpenChange={(o) => !o && setSelectedOrder(null)}>
        <DrawerContent side="right" showCloseButton={false} className="gap-0 overflow-hidden p-0">
          {selectedOrder && (() => {
            const o = selectedOrder;
            const { head, tail } = splitOrderNumber(o.orderNumber);
            const { name, phone } = customerOf(o);
            const actions = nextActions(o);
            return (
              <>
                <DrawerHeader className="shrink-0 gap-2 p-5 pb-3">
                  <DrawerTitle className="flex items-start gap-2 font-medium">
                    <Receipt className="mt-1 h-4 w-4 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block font-mono text-xl font-bold leading-none tracking-tight tabular-nums">#{tail}</span>
                      {head && <span className="mt-1 block font-mono text-[11px] font-normal text-muted-foreground">{o.orderNumber}</span>}
                    </span>
                    <span className="ml-auto flex shrink-0 items-center gap-0.5">
                      <button
                        onClick={() => void copyOrderNumber(o.orderNumber)}
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        aria-label="Copy order number"
                      >
                        {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                      </button>
                      <button
                        onClick={() => setSelectedOrder(null)}
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        aria-label="Close"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </span>
                  </DrawerTitle>
                  <DrawerDescription className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="tabular-nums">{new Date(o.createdAt).toLocaleString("en-IN")}</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className={cn("h-2 w-2 rounded-full", PAY_DOT[o.paymentMethod] ?? "bg-muted-foreground")} />
                      {payLabel(o.paymentMethod)}
                    </span>
                    <Badge variant="outline" className={cn("text-[11px]", statusClass(o.status))}>
                      {STATUS_LABEL[o.status] ?? o.status}
                    </Badge>
                    {o.fulfilment && <Badge variant="outline" className="text-[11px]">{o.fulfilment === "pickup" ? "Pickup" : "Delivery"}</Badge>}
                  </DrawerDescription>
                </DrawerHeader>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-5">
                  <Card className="py-0">
                    <CardContent className="flex flex-row items-center gap-3 p-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-[11px] font-bold text-primary">
                        {initials(name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{name}</div>
                        {phone ? (
                          <div className="flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground">
                            <Phone className="h-3 w-3" /> {phone}
                          </div>
                        ) : (
                          <div className="text-xs text-muted-foreground">No phone</div>
                        )}
                        {o.deliveryAddress && <div className="mt-1 text-xs text-muted-foreground">{o.deliveryAddress}</div>}
                      </div>
                      <Badge variant="outline" className="text-[11px]">
                        {o.onlineUser ? "Online account" : "Guest"}
                      </Badge>
                    </CardContent>
                  </Card>

                  <div>
                    <div className="mb-2 flex items-center gap-2">
                      <ShoppingBag className="h-4 w-4 text-primary" />
                      <span className="text-sm font-semibold">Items</span>
                      <Badge variant="secondary" className="text-xs tabular-nums">{o.items.length}</Badge>
                    </div>
                    <Card className="overflow-hidden py-0">
                      <div className="max-h-[28vh] overflow-auto">
                        <Table>
                          <TableHeader className="sticky top-0 bg-card">
                            <TableRow className="hover:bg-transparent">
                              <TableHead className="w-8 text-xs">#</TableHead>
                              <TableHead className="text-xs">Product</TableHead>
                              <TableHead className="text-center text-xs">Qty</TableHead>
                              <TableHead className="text-right text-xs">Amount</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {o.items.map((it, idx) => (
                              <TableRow key={it.id} className="hover:bg-muted/30">
                                <TableCell className="text-xs tabular-nums text-muted-foreground">{idx + 1}</TableCell>
                                <TableCell>
                                  <div className="text-[13px] font-medium leading-tight">{it.name}</div>
                                  <div className="text-[11px] tabular-nums text-muted-foreground">
                                    {formatINR(num(it.price))} {it.unit ? `/ ${it.unit}` : ""}
                                  </div>
                                </TableCell>
                                <TableCell className="text-center font-mono text-xs tabular-nums">
                                  {it.weight != null && Number(it.weight) > 0 ? `${it.weight} kg` : `${it.quantity ?? 1} ${it.unit}`}
                                </TableCell>
                                <TableCell className="text-right text-[13px] font-bold tabular-nums">{formatINR(num(it.lineTotal))}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </Card>
                  </div>

                  <Card className="bg-muted/20 py-0">
                    <CardContent className="space-y-2 p-3 text-sm tabular-nums">
                      <div className="flex justify-between text-muted-foreground">
                        <span>Subtotal</span>
                        <span className="font-medium text-foreground">{formatINR(num(o.subtotal))}</span>
                      </div>
                      <div className="flex justify-between text-muted-foreground">
                        <span>Delivery fee</span>
                        <span className="font-medium text-foreground">{formatINR(num(o.deliveryFee))}</span>
                      </div>
                      <Separator />
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1 font-bold">
                          <CreditCard className="h-4 w-4" /> Grand Total
                        </span>
                        <span className="text-lg font-black text-primary">{formatINR(num(o.total))}</span>
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Payment</span>
                        <span className="font-medium capitalize text-foreground">{payLabel(o.paymentMethod)}</span>
                      </div>
                      {o.handledByUser && (
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>Handled by</span>
                          <span className="font-medium text-foreground">{o.handledByUser.name}</span>
                        </div>
                      )}
                      {o.notes && <div className="border-t pt-2 text-xs text-muted-foreground">Note: {o.notes}</div>}
                    </CardContent>
                  </Card>
                </div>

                <div className="flex shrink-0 gap-2 border-t bg-muted/30 p-4">
                  <Button variant="outline" className="h-9 flex-1" onClick={() => setSelectedOrder(null)}>
                    <X className="h-4 w-4" /> Close
                  </Button>
                  {actions.map((a) => (
                    <Button
                      key={a.status}
                      className={cn("h-9 flex-1", a.danger && "text-destructive")}
                      variant={a.danger ? "outline" : "default"}
                      disabled={busyId === o.id || offline}
                      title={offline ? reason : undefined}
                      onClick={() => void move(o, a.status)}
                    >
                      {busyId === o.id ? "Working…" : a.label}
                    </Button>
                  ))}
                  {actions.length === 0 && (
                    <Button className="h-9 flex-1" disabled={offline} title={offline ? reason : undefined}>
                      No further action
                    </Button>
                  )}
                </div>
              </>
            );
          })()}
        </DrawerContent>
      </Drawer>
    </>
  );
}
