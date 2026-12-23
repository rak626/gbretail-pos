"use client";

import { useEffect, useRef, useState } from "react";
import { useCartStore } from "@/store/cartStore";
import { formatINR, formatUPIPaymentUrl } from "@/lib/utils";
import { generateReceiptHTML, printReceiptHTML, type ReceiptPayment } from "@/lib/print";
import { derivePayments } from "@/lib/receipt/payments";
import { billRoundOff, round2 } from "@/lib/receipt/tax";
import { Banknote, BookOpen, QrCode, Wallet, type LucideIcon } from "lucide-react";
import { createOrder, settleOrder, fetchOrder } from "@/lib/api";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/userFacingError";
import { showToast } from "@/components/toast";
import { useAuthStore } from "@/store/authStore";
import { useOnlineStore } from "@/store/onlineStore";
import { useReceiptShop } from "@/hooks/useReceiptShop";
import { useReceiptMeta } from "@/hooks/useReceiptMeta";
import { OFFLINE_REASON } from "@/hooks/useOfflineBlock";
import type { CheckoutOrderItem } from "@/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";

type PaymentMethod = "cash" | "upi" | "khata" | "split";

// One idempotency key per bill attempt-session: every tap of Pay for the same open
// bill reuses it, so network retries / double-taps return the original order.
function newBillKey(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    // fall through to Math.random fallback
  }
  return `bill-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function PaymentModal() {
  const {
    paymentModalOpen,
    closePaymentModal,
    items,
    discount,
    currentCustomer,
    setCurrentCustomer,
    clearCart,
    calculateGrandTotal,
    recordRecentOnSale,
    pickupOrder,
    unloadPickupOrder,
  } = useCartStore();

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [creditTerm, setCreditTerm] = useState<"7" | "15" | "30" | "custom">("15");
  const [customDays, setCustomDays] = useState("");
  const [splitCash, setSplitCash] = useState("");
  const [splitUpi, setSplitUpi] = useState("");
  const [cashReceived, setCashReceived] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const selectedCounterId = useAuthStore((s) => s.selectedCounterId);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const billKeyRef = useRef<string>("");
  // Latest confirm handler for the active method, refreshed after every render
  // so the global Enter shortcut always calls the current closures.
  const confirmActiveRef = useRef<() => void>(() => undefined);
  const online = useOnlineStore((s) => s.online);
  const checkNow = useOnlineStore((s) => s.checkNow);
  const receiptShop = useReceiptShop();
  const receiptMeta = useReceiptMeta();
  const offline = !online;
  const grandTotal = calculateGrandTotal();
  const cashReceivedNum = round2(parseFloat(cashReceived) || 0);
  const cashChange = round2(cashReceivedNum - grandTotal);
  const cashInsufficient = cashReceivedNum < grandTotal;
  const gstActive = !pickupOrder && receiptShop?.gstEnabled === true && (Number(receiptShop?.gstRate) || 0) > 0;

  // Fresh key per bill: regenerated every time the sheet opens for this cart.
  // Also re-check connectivity on open so the offline state is current, not last heartbeat.
  // Cash tendered defaults to the exact total so the common path stays one tap.
  useEffect(() => {
    if (paymentModalOpen) {
      billKeyRef.current = newBillKey();
      setSaveError(null);
      setPaymentMethod("cash");
      setCashReceived(calculateGrandTotal().toFixed(2));
      void checkNow();
    }
  }, [paymentModalOpen, checkNow, calculateGrandTotal]);

  // Mock-style shortcuts: 1–4 switch method while not typing.
  // Enter confirms the active method from anywhere except a focused button
  // (where Enter activates that button); Ctrl/Meta/Alt+Enter always confirms.
  // Esc is handled by the dialog itself.
  useEffect(() => {
    if (!paymentModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey || e.altKey)) {
        e.preventDefault();
        confirmActiveRef.current();
        return;
      }
      if (e.key === "Enter" && target?.tagName !== "BUTTON") {
        e.preventDefault();
        confirmActiveRef.current();
        return;
      }
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      const key = e.key.toLowerCase();
      const method: PaymentMethod | null =
        key === "1"
          ? "cash"
          : key === "2"
            ? "upi"
            : key === "3"
              ? "khata"
              : key === "4"
                ? "split"
                : null;
      if (!method || (method === "khata" && pickupOrder)) return;
      e.preventDefault();
      setPaymentMethod(method);
      // Move DOM focus to the selected method button too, so the focus ring
      // follows the selection and Tab flows into that method's panel fields.
      document.querySelector<HTMLButtonElement>(`[data-payment-method="${method}"]`)?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paymentModalOpen, pickupOrder]);

  // Cart item ids are shop-product ids (Task 12). Send them as shopProductId;
  // FEFO batch selection stays server-side so the client never guesses a batch.
  const buildOrderItems = (): CheckoutOrderItem[] =>
    items.map((item) => {
      // The backend recomputes lineTotal = price × units and rejects any drift.
      // Persisted carts can hold stale lines (older billing math), so send the
      // backend's own math for product lines instead of the stored lineTotal.
      const units = item.weight && item.weight > 0 ? item.weight : item.quantity;
      const lineTotal = !item.isCustom && units && units > 0
        ? Math.round(item.price * units * 100) / 100
        : item.lineTotal;
      return {
        shopProductId: item.isCustom ? null : (item.productId ?? null),
        name: item.name,
        price: item.price,
        unit: item.unit || "pcs",
        // Loose lines carry quantity 0 + weight; send null quantity so the
        // backend derives units from weight instead of rejecting 0.
        quantity: item.weight ? null : (item.quantity ?? null),
        weight: item.weight ?? null,
        lineTotal,
        isCustom: item.isCustom,
        costPrice: item.costPrice ?? null,
        category: item.category ?? null,
      };
    });

  const buildReceiptItems = () =>
    items.map((item) => ({
      name: item.name,
      qty: item.isCustom ? String(item.unit) : item.is_loose || item.weight ? `${item.weight ?? 0}` : `${item.quantity ?? 1}`,
      quantity: item.quantity ?? null,
      weight: item.weight ?? null,
      price: item.price,
      perUnit: item.isCustom ? item.unit : item.is_loose || item.weight ? "kg" : item.unit || "pcs",
      unit: item.unit,
      isCustom: item.isCustom,
      lineTotal: item.lineTotal,
      articleCode: item.productId ? String(item.productId).slice(-10) : undefined,
    }));

  const printReceipt = (
    orderItems: { name: string; lineTotal: number; qty?: string; rate?: string; price?: number; perUnit?: string; unit?: string; quantity?: number | null; weight?: number | null; isCustom?: boolean; articleCode?: string }[],
    total: number,
    disc: number,
    custName?: string,
    orderNumber?: string,
    payments?: ReceiptPayment[],
    phone?: string | null
  ) => {
    // Never print a fake server number: unconfirmed prints are watermarked, not numbered.
    const billNo = orderNumber ?? `DRAFT — NOT SAVED`;
    const html = generateReceiptHTML(orderItems as any, total, disc, custName, billNo, receiptShop, {
      ...receiptMeta,
      billNo,
      billDate: new Date(),
      payments,
      customerPhone: phone ?? currentCustomer?.phone ?? null,
    });
    const ok = printReceiptHTML(html);
    if (!ok) {
      // Popup blocked and iframe failed — surface via console + alert fallback (kiosk safe).
      console.warn("[print] popup blocked — allow popups or use browser print");
    }
  };

  const saveOrder = async (paymentMethod: "cash" | "upi" | "khata" | "split", extra?: { customerName?: string; customerPhone?: string; creditDays?: number; splitCash?: number; splitUpi?: number }) => {
    if (items.length === 0) return null;
    // Reuse the bill key across retries of this sheet so a retry can never double-bill.
    if (!billKeyRef.current) billKeyRef.current = newBillKey();
    try {
      const orderItems = buildOrderItems();
      const netTotal = round2(Math.max(0, orderItems.reduce((s, i) => s + i.lineTotal, 0) - discount));
      const order = (await createOrder({
        items: orderItems,
        total: grandTotal,
        discount,
        roundOff: billRoundOff(netTotal),
        paymentMethod,
        splitCash: extra?.splitCash,
        splitUpi: extra?.splitUpi,
        customerId: currentCustomer?.id,
        customerName: extra?.customerName ?? currentCustomer?.name,
        customerPhone: extra?.customerPhone ?? currentCustomer?.phone,
        creditDays: extra?.creditDays,
        counterId: selectedCounterId ?? undefined,
      }, { idempotencyKey: billKeyRef.current })) as unknown as { orderNumber: string; customer?: { id: string; name: string; phone: string | null; balance: number; createdAt: string; updatedAt: string } };
      setSaveError(null);
      return order as unknown as { orderNumber: string; customer?: unknown };
    } catch (e) {
      setSaveError(`${errorMessage(e, "Save failed")} — safe to retry, this bill won't be charged twice.`);
      return null;
    }
  };

  const fail = () => {
    setSaving(false);
  };

  /**
   * Pickup-settlement path: collects payment against the loaded online order.
   * Same row → delivered; no new bill, no stock movement, frozen total.
   * Returns the settled order, or null (error already surfaced).
   */
  const settlePickup = async (
    paymentMethod: "cash" | "upi" | "split",
    extra?: { splitCash?: number; splitUpi?: number }
  ) => {
    if (!pickupOrder || items.length === 0) return null;
    try {
      const order = await settleOrder(pickupOrder.id, {
        paymentMethod,
        counterId: selectedCounterId ?? undefined,
        splitCash: extra?.splitCash,
        splitUpi: extra?.splitUpi,
      });
      setSaveError(null);
      return order;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Order changed under us (settled elsewhere / cancelled) — reload truth.
        try {
          const fresh = await fetchOrder(pickupOrder.id);
          if (String(fresh.status).toLowerCase() === "delivered") {
            setSaveError("Already collected — this order shows delivered. Hand over nothing more.");
          } else if (String(fresh.status).toLowerCase() === "cancelled") {
            setSaveError("Order was cancelled — stock was released. Unload and bill as a normal sale if the customer still wants the items.");
            unloadPickupOrder();
          } else {
            setSaveError("Order changed while collecting — re-check it in Pickup order and retry.");
          }
        } catch {
          setSaveError(errorMessage(e, "Settle conflict — retry."));
        }
        return null;
      }
      setSaveError(`${errorMessage(e, "Settle failed")} — safe to retry, nothing was charged twice.`);
      return null;
    }
  };

  const blocked = () => {
    // Offline is no longer a block — createOrder() queues the bill for replay on reconnect.
    // Keep this hook for future non-offline blocks (e.g. printer out of paper).
    return false;
  };

  // Close + clear after a completed sale. Focus is deliberately left alone.
  const completeSale = () => {
    closePaymentModal();
    clearCart();
  };

  // Offline path: the sale is queued, so print a draft slip the cashier can
  // hand over, and tell them it will sync later.
  const finishQueuedSale = (payments?: ReceiptPayment[], custName?: string) => {
    printReceipt(buildReceiptItems(), grandTotal, discount, custName ?? currentCustomer?.name, undefined, payments);
    showToast({
      title: "Sale queued offline",
      description: "Draft receipt printed. It will sync when you reconnect.",
      category: "offline",
      durationMs: 8_000,
    });
    recordRecentOnSale();
    completeSale();
    setSaving(false);
  };

  const isQueued = (result: unknown): boolean => Boolean((result as { _queued?: boolean } | null)?._queued);

  const finishSettledSale = (orderNumber: string | undefined, payments?: ReceiptPayment[]) => {
    const orderItems = buildReceiptItems();
    printReceipt(orderItems, grandTotal, discount, currentCustomer?.name, orderNumber, payments);
    recordRecentOnSale();
    completeSale();
    setSaving(false);
  };

  const handleCash = async () => {
    if (saving || blocked() || cashInsufficient) return;
    setSaving(true);
    if (pickupOrder) {
      const settled = await settlePickup("cash");
      if (!settled) return fail();
      finishSettledSale(settled.orderNumber, derivePayments({ paymentMethod: "cash", total: grandTotal, cashReceived: cashReceivedNum }));
      return;
    }
    const saved = await saveOrder("cash");
    if (!saved) return fail();
    if (isQueued(saved)) {
      finishQueuedSale(derivePayments({ paymentMethod: "cash", total: grandTotal, cashReceived: cashReceivedNum }));
      return;
    }
    const orderNumber = (saved as unknown as { orderNumber?: string })?.orderNumber;
    const orderItems = buildReceiptItems();
    printReceipt(orderItems, grandTotal, discount, currentCustomer?.name, orderNumber, derivePayments({ paymentMethod: "cash", total: grandTotal, cashReceived: cashReceivedNum }));
    recordRecentOnSale();
    completeSale();
    setSaving(false);
  };

  const handleUPIPayment = async () => {
    if (saving || blocked()) return;
    const url = formatUPIPaymentUrl(grandTotal, receiptShop?.upiId, receiptShop?.receiptName || receiptShop?.name);
    window.open(url, "_blank");
    setSaving(true);
    if (pickupOrder) {
      const settled = await settlePickup("upi");
      if (!settled) return fail();
      setTimeout(() => finishSettledSale(settled.orderNumber, derivePayments({ paymentMethod: "upi", total: grandTotal, upiId: receiptShop?.upiId })), 1500);
      return;
    }
    const saved = await saveOrder("upi");
    if (!saved) return fail();
    if (isQueued(saved)) {
      finishQueuedSale(derivePayments({ paymentMethod: "upi", total: grandTotal, upiId: receiptShop?.upiId }));
      return;
    }
    const orderNumber = (saved as unknown as { orderNumber?: string })?.orderNumber;
    const orderItems = buildReceiptItems();
    setTimeout(() => {
      printReceipt(orderItems, grandTotal, discount, currentCustomer?.name, orderNumber, derivePayments({ paymentMethod: "upi", total: grandTotal, upiId: receiptShop?.upiId }));
      recordRecentOnSale();
      completeSale();
      setSaving(false);
    }, 1500);
  };

  const handleKhata = async () => {
    const name = customerName.trim() || currentCustomer?.name?.trim() || "";
    const phone = customerPhone.trim() || currentCustomer?.phone || "";
    if (!name) return;
    if (saving || blocked()) return;
    // resolve credit days: 7 / 15 / 30 / custom
    let cd = 15;
    if (creditTerm === "7") cd = 7;
    else if (creditTerm === "15") cd = 15;
    else if (creditTerm === "30") cd = 30;
    else if (creditTerm === "custom") {
      const n = parseInt(customDays, 10);
      cd = isNaN(n) || n < 1 ? 30 : Math.min(365, n);
    }
    if (creditTerm === "custom" && (!customDays || isNaN(parseInt(customDays, 10)) || parseInt(customDays, 10) < 1)) return;
    setSaving(true);
    const saved = await saveOrder("khata", { customerName: name, customerPhone: phone, creditDays: cd });
    if (!saved) return fail();
    if (isQueued(saved)) {
      finishQueuedSale(derivePayments({ paymentMethod: "khata", total: grandTotal, customerName: name }), name);
      return;
    }
    const savedCustomer = (saved as unknown as { customer?: { id: string; name: string; phone: string | null; balance: number } })?.customer;
    if (savedCustomer && typeof savedCustomer === "object") {
      const normalized = {
        ...savedCustomer,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      } as unknown as typeof currentCustomer;
      setCurrentCustomer(normalized);
    }
    const orderNumber = (saved as unknown as { orderNumber?: string })?.orderNumber;
    const orderItems = buildReceiptItems();
    printReceipt(orderItems, grandTotal, discount, name, orderNumber, derivePayments({ paymentMethod: "khata", total: grandTotal, customerName: name }), phone);
    recordRecentOnSale();
    completeSale();
    setSaving(false);
  };

  const handleSplitBill = async () => {
    const cash = parseFloat(splitCash) || 0;
    const upi = parseFloat(splitUpi) || 0;
    if (Math.abs(cash + upi - grandTotal) > 0.01) return;
    if (saving || blocked()) return;
    setSaving(true);
    if (pickupOrder) {
      const settled = await settlePickup("split", { splitCash: cash, splitUpi: upi });
      if (!settled) return fail();
      const orderItems = buildReceiptItems();
      const label = currentCustomer?.name ? `${currentCustomer.name} (Split: Cash ${formatINR(cash)} + UPI ${formatINR(upi)})` : `Split: Cash ${formatINR(cash)} + UPI ${formatINR(upi)}`;
      printReceipt(orderItems, grandTotal, discount, label, settled.orderNumber, derivePayments({ paymentMethod: "split", cashAmount: cash, upiAmount: upi, total: grandTotal, upiId: receiptShop?.upiId }));
      recordRecentOnSale();
      completeSale();
      setSaving(false);
      return;
    }
    const saved = await saveOrder("split", { splitCash: cash, splitUpi: upi });
    if (!saved) return fail();
    if (isQueued(saved)) {
      finishQueuedSale(derivePayments({ paymentMethod: "split", cashAmount: cash, upiAmount: upi, total: grandTotal, upiId: receiptShop?.upiId }));
      return;
    }
    const orderNumber = (saved as unknown as { orderNumber?: string })?.orderNumber;
    const orderItems = buildReceiptItems();
    const label = currentCustomer?.name ? `${currentCustomer.name} (Split: Cash ${formatINR(cash)} + UPI ${formatINR(upi)})` : `Split: Cash ${formatINR(cash)} + UPI ${formatINR(upi)}`;
    printReceipt(orderItems, grandTotal, discount, label, orderNumber, derivePayments({ paymentMethod: "split", cashAmount: cash, upiAmount: upi, total: grandTotal, upiId: receiptShop?.upiId }));
    recordRecentOnSale();
    completeSale();
    setSaving(false);
  };

  // Keep the global Enter shortcut pointed at the active method's handler.
  // No dependency array: refresh after every render so closures stay current.
  useEffect(() => {
    confirmActiveRef.current = () => {
      if (paymentMethod === "cash") void handleCash();
      else if (paymentMethod === "upi") void handleUPIPayment();
      else if (paymentMethod === "khata") {
        if (!pickupOrder) void handleKhata();
      } else void handleSplitBill();
    };
  });

  const firstItem = items[0];
  const firstItemSummary = firstItem
    ? `${firstItem.name} × ${firstItem.isCustom ? firstItem.unit : firstItem.is_loose || firstItem.weight ? (firstItem.weight ?? 0) : (firstItem.quantity ?? 1)}${items.length > 1 ? ` · +${items.length - 1} more` : ""}`
    : "";
  const grandTotalSubtext = [firstItemSummary, gstActive ? "(Incl. taxes)" : ""].filter(Boolean).join(" ");

  const paymentMethods: { key: PaymentMethod; label: string; hint: string; badge: string; icon: LucideIcon }[] = [
    { key: "cash", label: "Cash", hint: "Instant tender & change", badge: "1", icon: Banknote },
    { key: "upi", label: "UPI QR", hint: `Scan QR to pay ${formatINR(grandTotal)}`, badge: "2", icon: QrCode },
    ...(pickupOrder ? [] : [{ key: "khata" as PaymentMethod, label: "Khata (Credit)", hint: "Add to khata", badge: "3", icon: BookOpen }]),
    { key: "split", label: "Split Bill", hint: "Cash + UPI", badge: "4", icon: Wallet },
  ];

  return (
    <Dialog open={paymentModalOpen} onOpenChange={(o) => !o && closePaymentModal()}>
      <DialogContent finalFocus={false} className="sm:max-w-[780px] p-0 gap-0 max-h-[90vh] overflow-y-auto">
        <DialogHeader className="p-6 pb-4">
          <DialogTitle className="text-[17px]">{pickupOrder ? `Collect pickup payment · ${pickupOrder.orderNumber}` : "Payment"}</DialogTitle>
        </DialogHeader>

        <div className="px-6 pb-6 space-y-4">
          <Card className="bg-primary/5 border-primary/10 py-0">
            <CardContent className="p-4">
              <div className="text-[11px] font-medium text-muted-foreground tracking-wide uppercase">Grand Total</div>
              <div className="text-[28px] font-black tracking-tight text-primary tabular-nums leading-tight">{formatINR(grandTotal)}</div>
              {grandTotalSubtext && <div className="text-[11px] leading-snug text-muted-foreground">{grandTotalSubtext}</div>}
            </CardContent>
          </Card>

          {saveError && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11px] leading-snug text-destructive" role="alert">
              <span className="font-semibold">Not saved yet. </span>
              {saveError}
            </div>
          )}

          {offline && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11px] leading-snug text-destructive" role="alert">
              <span className="font-semibold">You&apos;re offline. </span>
              Bills will queue and auto-sync when you reconnect. Keep this tab open.
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-[232px_1fr]">
            <div className="grid grid-cols-2 gap-2 content-start md:grid-cols-1" role="tablist" aria-label="Payment method">
              {paymentMethods.map((method) => {
                const active = paymentMethod === method.key;
                const Icon = method.icon;
                return (
                  <Button
                    key={method.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-payment-method={method.key}
                    variant={active ? "default" : "outline"}
                    size="sm"
                    onClick={(e) => {
                      setPaymentMethod(method.key);
                      e.currentTarget.focus();
                    }}
                    className="h-auto w-full justify-between gap-2 px-3 py-3 text-left"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="size-5 shrink-0" />
                      <span className="flex min-w-0 flex-col items-start gap-0.5">
                        <span className="text-sm font-bold leading-tight">{method.label}</span>
                        <span className="hidden max-w-full truncate text-[11px] font-normal opacity-80 sm:block">{method.hint}</span>
                      </span>
                    </span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${active ? "bg-primary-foreground/20" : "bg-muted text-muted-foreground"}`}>{method.badge}</span>
                  </Button>
                );
              })}
            </div>

            <div className="min-w-0">
          {paymentMethod === "cash" && (
          <div className="space-y-2.5 rounded-md border p-3">
            <div className="space-y-1.5">
              <Label className="text-[13px] font-semibold">Cash Received (₹)</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={cashReceived}
                onChange={(e) => setCashReceived(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                placeholder="0.00"
                className="h-11 text-[15px] tabular-nums"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="h-8 px-3 text-xs tabular-nums" onClick={() => setCashReceived(grandTotal.toFixed(2))}>
                Exact {formatINR(grandTotal)}
              </Button>
              {[50, 100, 200, 500].map((denomination) => (
                <Button key={denomination} type="button" variant="outline" size="sm" className="h-8 px-3 text-xs tabular-nums" onClick={() => setCashReceived(String(denomination))}>
                  {formatINR(denomination)}
                </Button>
              ))}
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Change to Return</span>
              <span className={`font-semibold tabular-nums ${cashChange >= 0 ? "text-green-600 dark:text-green-400" : "text-destructive"}`}>
                {formatINR(cashChange)}
              </span>
            </div>
            <Button onClick={handleCash} disabled={saving || items.length === 0 || cashInsufficient} title={saving ? "Processing…" : undefined} size="sm" className="w-full h-11 text-sm bg-green-700 text-white hover:bg-green-800 dark:bg-green-700 dark:hover:bg-green-800">
              <span className="font-bold">{saving ? "Saving…" : offline ? "Queue offline sale" : "Complete Cash Payment"}</span>
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold">Enter</span>
            </Button>
          </div>
          )}

          {paymentMethod === "upi" && (
            <div className="space-y-3 rounded-md border p-4 text-center">
              <div className="text-[13px] font-semibold">UPI QR</div>
              <div className="text-[24px] font-black tracking-tight tabular-nums">{formatINR(grandTotal)}</div>
              <div className="text-xs text-muted-foreground">
                Scan QR to pay {formatINR(grandTotal)}
                {receiptShop?.upiId ? ` · ${receiptShop.upiId}` : ""}
              </div>
              <Button onClick={handleUPIPayment} disabled={saving || items.length === 0} title={saving ? "Processing…" : undefined} size="sm" className="w-full bg-blue-600 hover:bg-blue-700 text-white dark:bg-blue-600 dark:hover:bg-blue-700 dark:text-white h-11 text-sm">
                <span className="font-bold">{saving ? "Saving…" : offline ? "Queue offline UPI sale" : "Pay via UPI QR"}</span>
                <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold">Enter</span>
              </Button>
            </div>
          )}

          {/* Khata is a counter-sale credit line — never offered on pickup settlement. */}
          {!pickupOrder && paymentMethod === "khata" && (
              <div className="space-y-2.5 rounded-md border p-3">
                <Label className="text-[13px] font-semibold">Khata (Credit)</Label>
            <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={currentCustomer?.name ?? "Customer name"} className="h-11 text-[15px]" />
            <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder={currentCustomer?.phone ?? "Phone number"} type="tel" className="h-11 text-[15px]" />
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Credit term</Label>
              <div className="grid grid-cols-4 gap-2">
                {(["7", "15", "30", "custom"] as const).map((t) => (
                  <Button
                    key={t}
                    type="button"
                    variant={creditTerm === t ? "default" : "outline"}
                    size="sm"
                    className="h-9 text-[13px] px-1"
                    onClick={() => setCreditTerm(t)}
                  >
                    {t === "7" ? "7 days" : t === "15" ? "15 days" : t === "30" ? "1 month" : "Custom"}
                  </Button>
                ))}
              </div>
              {creditTerm === "custom" && (
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={customDays}
                  onChange={(e) => setCustomDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
                  placeholder="Custom days (1-365)"
                  className="h-11 text-[15px]"
                  autoFocus
                />
              )}
              <div className="text-[10px] text-muted-foreground">
                Due: {(() => {
                  let d = 15;
                  if (creditTerm === "7") d = 7;
                  else if (creditTerm === "15") d = 15;
                  else if (creditTerm === "30") d = 30;
                  else d = parseInt(customDays || "0", 10) || 0;
                  if (!d) return "— select term";
                  const due = new Date();
                  due.setHours(0, 0, 0, 0);
                  due.setDate(due.getDate() + d);
                  return `${d} days → ${due.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`;
                })()}
              </div>
            </div>
            <Button
              onClick={handleKhata}
              disabled={saving || (!customerName.trim() && !currentCustomer) || (creditTerm === "custom" && (!customDays || parseInt(customDays, 10) < 1))}
              title={saving ? "Processing…" : undefined}
              variant="secondary"
              size="sm"
              className="w-full bg-violet-600 hover:bg-violet-700 text-white dark:bg-violet-600 h-11 text-sm"
            >
              {saving ? "Saving…" : offline ? "Queue khata offline" : `Add to Khata — ${formatINR(grandTotal)}`}
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold">Enter</span>
            </Button>
          </div>
          )}

          {paymentMethod === "split" && (
          <div className="space-y-2 rounded-md border p-3">
            <Label className="text-[13px] font-semibold">Split Bill (Cash + UPI)</Label>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Cash</Label>
                <Input
                  type="number"
                  value={splitCash}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSplitCash(v);
                    const cash = parseFloat(v) || 0;
                    setSplitUpi(cash ? (grandTotal - cash).toFixed(2) : "");
                  }}
                  placeholder="0.00"
                  className="h-11 text-[15px] tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">UPI</Label>
                <Input
                  type="number"
                  value={splitUpi}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSplitUpi(v);
                    const upi = parseFloat(v) || 0;
                    setSplitCash(upi ? (grandTotal - upi).toFixed(2) : "");
                  }}
                  placeholder="0.00"
                  className="h-11 text-[15px] tabular-nums"
                />
              </div>
            </div>
            <div className="text-xs text-center text-muted-foreground tabular-nums">
              Cash {formatINR(parseFloat(splitCash) || 0)} + UPI {formatINR(parseFloat(splitUpi) || 0)} = {formatINR((parseFloat(splitCash) || 0) + (parseFloat(splitUpi) || 0))} / {formatINR(grandTotal)}
            </div>
            <Button onClick={handleSplitBill} disabled={saving || Math.abs((parseFloat(splitCash) || 0) + (parseFloat(splitUpi) || 0) - grandTotal) > 0.01} title={saving ? "Processing…" : undefined} size="sm" className="w-full bg-gradient-to-r from-primary to-blue-600 text-white hover:opacity-90 h-11 text-sm">
              {saving ? "Saving…" : offline ? "Queue split offline" : "Pay Split Bill"}
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold">Enter</span>
            </Button>
          </div>
          )}
            </div>
          </div>

        </div>
        <div className="space-y-3 px-6 pb-5 pt-1">
          <div className="text-[11px] text-muted-foreground">
            1–4 Switch Method · Tab Next Field · Enter / Ctrl+Enter Confirm &amp; Pay · Esc Cancel
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => {
              const orderItems = buildReceiptItems();
              printReceipt(orderItems, grandTotal, discount);
            }} className="h-11 px-6 text-sm">
              Print Receipt Only
            </Button>
            <Button variant="outline" onClick={closePaymentModal} className="h-11 px-6 min-w-[110px] text-sm">Close</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
