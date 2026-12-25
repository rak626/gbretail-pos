"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { PackageSearch, Loader2, Lock, PhoneCall } from "lucide-react";
import { useCartStore } from "@/store/cartStore";
import { fetchOrder, fetchOrders } from "@/lib/api";
import { errorMessage } from "@/lib/userFacingError";
import { ErrorMessage } from "@/components/ui/error-message";
import { formatINR } from "@/lib/format";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Kbd } from "@/components/ui/kbd";
import type { Order } from "@/types";

const SETTLABLE = ["pending", "confirmed", "packed"];

function maskPhone(phone: string | null | undefined): string {
  const p = (phone ?? "").replace(/\D/g, "");
  if (p.length < 4) return "—";
  return `••••••${p.slice(-4)}`;
}

function statusBadge(status: string) {
  const s = status.toLowerCase();
  if (s === "pending") return <Badge variant="secondary">Pending</Badge>;
  if (s === "confirmed") return <Badge variant="default">Confirmed</Badge>;
  if (s === "packed") return <Badge variant="default" className="bg-blue-600">Packed</Badge>;
  if (s === "delivered") return <Badge variant="default" className="bg-emerald-600">Delivered</Badge>;
  if (s === "cancelled") return <Badge variant="destructive">Cancelled</Badge>;
  return <Badge variant="outline">{status}</Badge>;
}

export function PickupOrderButton() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Shift+P (billing shortcut) opens the pickup dialog — billing screen only.
  useEffect(() => {
    const h = () => {
      if (pathname === "/") setOpen(true);
    };
    window.addEventListener("open-pickup-orders", h);
    return () => window.removeEventListener("open-pickup-orders", h);
  }, [pathname]);
  // Rendered beside the customer card in the billing cart; only relevant there.
  if (pathname !== "/") return null;
  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-full min-h-11 w-full rounded-card gap-1.5 px-2 text-meta font-semibold"
        title="Find an online pickup order by ID or phone (Shift+P)"
      >
        <PackageSearch className="w-4 h-4" /> Pickup
        <Kbd className="hidden xl:inline-flex ml-0.5">⇧P</Kbd>
      </Button>
      {open && <PickupOrderDialog open={open} onOpenChange={setOpen} />}
    </>
  );
}

function PickupOrderDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const cartCount = useCartStore((s) => s.items.length);
  const loadPickupOrder = useCartStore((s) => s.loadPickupOrder);

  const [query, setQuery] = useState("");
  const [queue, setQueue] = useState<Order[]>([]);
  const [queueLoading, setQueueLoading] = useState(false);
  const [selected, setSelected] = useState<Order | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phoneCheck, setPhoneCheck] = useState("");
  const [loaded, setLoaded] = useState(false);
  // Whole-card selection in the queue (↑/↓ moves it, Enter opens the card).
  const [selectedIndex, setSelectedIndex] = useState(0);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const loadQueue = useCallback(async () => {
    setQueueLoading(true);
    setError(null);
    try {
      const res = await fetchOrders({ channel: "online", limit: 50 });
      setQueue((res.orders ?? []).filter((o) => SETTLABLE.includes(String(o.status).toLowerCase())));
      setSelectedIndex(0);
    } catch (e) {
      setError(errorMessage(e, "Couldn't load pickup queue"));
    } finally {
      setQueueLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelected(null);
      setPhoneCheck("");
      setLoaded(false);
      setError(null);
      setSelectedIndex(0);
      void loadQueue();
    }
  }, [open, loadQueue]);

  async function lookup(q: string) {
    const term = q.trim();
    if (!term) return;
    setDetailLoading(true);
    setError(null);
    setSelected(null);
    setPhoneCheck("");
    setLoaded(false);
    try {
      // Order numbers first (exact ID lookup)…
      try {
        const order = await fetchOrder(term);
        pickOrder(order);
        return;
      } catch {
        // …then fall back to phone search.
      }
      const digits = term.replace(/\D/g, "");
      const res = await fetchOrders({ channel: "online", customer: digits.length >= 4 ? digits : term, limit: 20 });
      const match = (res.orders ?? []).find((o) => SETTLABLE.includes(String(o.status).toLowerCase()));
      if (!match) {
        setError("No payable pickup order found for that ID or phone.");
        return;
      }
      pickOrder(await fetchOrder(match.id));
    } catch (e) {
      setError(errorMessage(e, "Lookup failed"));
    } finally {
      setDetailLoading(false);
    }
  }

  function pickOrder(order: Order) {
    if (order.channel && order.channel !== "online") {
      setError("That's a counter sale, not an online pickup order.");
      return;
    }
    if (!SETTLABLE.includes(String(order.status).toLowerCase())) {
      setError(`Order ${order.orderNumber ?? ""} is ${order.status} — only pending/confirmed/packed can be collected.`);
      return;
    }
    setSelected(order);
  }

  async function selectFromQueue(id: string) {
    setDetailLoading(true);
    setError(null);
    setPhoneCheck("");
    setLoaded(false);
    try {
      pickOrder(await fetchOrder(id));
    } catch (e) {
      setError(errorMessage(e, "Couldn't open order"));
    } finally {
      setDetailLoading(false);
    }
  }

  const selectedPos = queue.length > 0 ? Math.min(selectedIndex, queue.length - 1) : 0;

  // Modal-local shortcuts, capture phase (same pattern as HeldBillsDialog):
  // "/" focuses search; in the queue, ↑/↓ move the whole-card selection and
  // focus that card, Enter opens it (Enter in search still runs the lookup).
  // Inactive in the detail view (phone verify) and never steals Enter from
  // the search box lookup or non-card buttons (Find / Close).
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      // "/" jumps to the modal search box from anywhere except a text field
      // being typed in (the search box itself, phone verify). Capture +
      // stopPropagation keeps any billing-screen "/" handling behind the dialog.
      if (e.key === "/") {
        if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.tagName === "SELECT" || target?.isContentEditable) return;
        e.preventDefault();
        e.stopPropagation();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      // ↑/↓/Enter are queue-only — the detail (phone verify) view keeps native keys.
      if (selected) return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter") return;
      if (target?.tagName === "TEXTAREA" || target?.tagName === "SELECT" || target?.isContentEditable) return;
      if (e.key === "Enter" && target?.tagName === "INPUT") return;
      if (e.key === "Enter" && target?.tagName === "BUTTON" && !target.hasAttribute("data-pickup-card")) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        const next =
          e.key === "ArrowDown"
            ? Math.min(selectedPos + 1, Math.max(0, queue.length - 1))
            : Math.max(0, selectedPos - 1);
        setSelectedIndex(next);
        const el = cardRefs.current[next];
        el?.focus({ preventScroll: true });
        el?.scrollIntoView({ block: "nearest" });
        return;
      }
      const order = queue[selectedPos];
      if (!order) return;
      // preventDefault also stops the focused card's native Enter-click double-fire.
      e.preventDefault();
      e.stopPropagation();
      void selectFromQueue(order.id);
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, [open, selected, queue, selectedPos, selectFromQueue]);

  const orderPhone = (selected?.customer as unknown as { phone?: string | null } | null)?.phone
    ?? (selected as unknown as { deliveryPhone?: string | null } | null)?.deliveryPhone
    ?? null;
  // A pickup order must carry a customer phone — without one the load is
  // blocked (the customer has to be identified by phone at the counter).
  const phoneDigits = (orderPhone ?? "").replace(/\D/g, "");
  const needsVerify = phoneDigits.length >= 4;
  const verified = needsVerify && phoneCheck.replace(/\D/g, "") === phoneDigits.slice(-4);
  const cartBlocked = cartCount > 0;

  function handleLoad() {
    if (!selected || !verified || cartBlocked) return;
    if (loadPickupOrder(selected)) {
      setLoaded(true);
      setTimeout(() => onOpenChange(false), 600);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] p-0 gap-0 overflow-hidden max-h-[calc(100%-3rem)] flex flex-col">
        <DialogHeader className="p-5 pb-3 shrink-0">
          <DialogTitle className="text-[17px]">Collect pickup order</DialogTitle>
        </DialogHeader>
        <div className="px-5 pb-4 space-y-4 overflow-auto">
          <div className="flex gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              ref={searchRef}
              placeholder="ORD-20250115-… or 98765…"
              className="h-11 text-sm font-mono"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && lookup(query)}
            />
            <Button onClick={() => lookup(query)} disabled={detailLoading || !query.trim()} className="h-11 px-5">
              {detailLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Find"}
            </Button>
          </div>

          <ErrorMessage message={error} className="text-[13px]" />

          {selected ? (
            <div className="rounded-2xl border overflow-hidden">
              <div className="p-4 space-y-2 bg-muted/30">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold text-sm">{selected.orderNumber}</span>
                  {statusBadge(selected.status)}
                  <span className="ml-auto font-black text-lg tabular-nums">{formatINR(selected.total)}</span>
                </div>
                <div className="text-[13px] text-muted-foreground">
                  {(selected.customer as unknown as { name?: string } | null)?.name ?? "Walk-in"} · {maskPhone(orderPhone)}
                </div>
                <Separator />
                <ul className="space-y-1 text-[13px]">
                  {selected.items.map((it, i) => (
                    <li key={it.id ?? i} className="flex justify-between gap-2">
                      <span className="min-w-0 truncate">
                        {it.name} <span className="text-muted-foreground">× {it.quantity ?? it.weight ?? 1}</span>
                      </span>
                      <span className="font-semibold tabular-nums shrink-0">{formatINR(it.lineTotal)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-4 space-y-3">
                {needsVerify ? (
                  <div className="space-y-1.5">
                    <Label className="text-[13px] flex items-center gap-1.5">
                      <PhoneCall className="w-3.5 h-3.5" /> Ask the customer: phone ending in…?
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        value={phoneCheck}
                        onChange={(e) => setPhoneCheck(e.target.value.replace(/\D/g, "").slice(0, 4))}
                        placeholder={`Ends ${maskPhone(orderPhone)}`}
                        inputMode="numeric"
                        className="h-10 text-sm font-mono"
                      />
                      <span className={`flex items-center text-[13px] font-semibold ${verified ? "text-emerald-600" : "text-muted-foreground"}`}>
                        {verified ? "Verified ✓" : "Last 4 digits"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-[13px] font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <PhoneCall className="w-3.5 h-3.5 shrink-0" /> Customer phone missing — add the customer's phone number before pickup.
                  </p>
                )}
                {cartBlocked && (
                  <p className="text-[13px] font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" /> Clear the cart first — a pickup order needs an empty cart.
                  </p>
                )}
                {loaded ? (
                  <p className="text-[13px] font-semibold text-emerald-600">Loaded — collect payment from the cart.</p>
                ) : (
                  <Button onClick={handleLoad} disabled={!verified || cartBlocked} className="w-full h-11">
                    Load {selected.items.length} items to cart
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => { setSelected(null); setPhoneCheck(""); }} className="w-full">
                  ← Back to queue
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Awaiting pickup</span>
                {queue.length > 0 && <span className="text-[11px] text-muted-foreground">/ search · ↑↓ select · Enter open</span>}
              </div>
              {queueLoading ? (
                <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</p>
              ) : queue.length === 0 ? (
                <p className="text-sm text-muted-foreground">No pending pickup orders right now.</p>
              ) : (
                queue.map((o, i) => {
                  const phone =
                    (o.customer as unknown as { phone?: string | null } | null)?.phone ??
                    (o as unknown as { deliveryPhone?: string | null }).deliveryPhone ??
                    null;
                  const last4 = (phone ?? "").replace(/\D/g, "").slice(-4);
                  return (
                    <button
                      key={o.id}
                      ref={(el) => {
                        cardRefs.current[i] = el;
                      }}
                      data-pickup-card
                      data-selected={i === selectedPos || undefined}
                      onMouseEnter={() => setSelectedIndex(i)}
                      onClick={() => {
                        setSelectedIndex(i);
                        void selectFromQueue(o.id);
                      }}
                      className={`w-full rounded-xl border px-3.5 py-3 text-left transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                        i === selectedPos ? "border-primary bg-primary/5 ring-1 ring-primary/40" : "bg-card"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="font-mono text-[13px] font-bold truncate">{o.orderNumber}</span>
                        {statusBadge(o.status)}
                        <span className="ml-auto text-sm font-bold tabular-nums shrink-0">{formatINR(o.total)}</span>
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {(o.items ?? []).length} items{last4 ? ` · ••••${last4}` : ""}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
        <DialogFooter className="p-4 gap-3 border-t shrink-0">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="h-11 px-6 text-sm">Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
