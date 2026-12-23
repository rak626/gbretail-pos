"use client";

import { useEffect, useRef, useState } from "react";
import { useCartStore } from "@/store/cartStore";
import { useAuthStore } from "@/store/authStore";
import { useOnlineStore } from "@/store/onlineStore";
import { createOrder, settleOrder, fetchOrder, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/userFacingError";
import { billRoundOff, round2 } from "@/lib/receipt/tax";
import { derivePayments } from "@/lib/receipt/payments";
import { formatINR } from "@/lib/utils";
import { showToast } from "@/components/toast";
import { useReceiptShop } from "@/hooks/useReceiptShop";
import { useReceipt } from "./useReceipt";
import type { ReceiptPayment } from "@/lib/print";
import type { CheckoutOrderItem } from "@/types";

export type PaymentMethod = "cash" | "upi" | "khata" | "split";

export type KhataDetails = { name: string; phone: string; creditDays: number };

type SavedOrder = {
  orderNumber?: string;
  customer?: { id: string; name: string; phone: string | null; balance: number };
  _queued?: boolean;
};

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

/**
 * Single source for checkout side effects: create/settle/queue, idempotency,
 * receipt printing and closing the bill. Panels only collect their inputs.
 */
export function useCheckout() {
  const items = useCartStore((s) => s.items);
  const discount = useCartStore((s) => s.discount);
  const currentCustomer = useCartStore((s) => s.currentCustomer);
  const setCurrentCustomer = useCartStore((s) => s.setCurrentCustomer);
  const clearCart = useCartStore((s) => s.clearCart);
  const recordRecentOnSale = useCartStore((s) => s.recordRecentOnSale);
  const pickupOrder = useCartStore((s) => s.pickupOrder);
  const unloadPickupOrder = useCartStore((s) => s.unloadPickupOrder);
  const grandTotal = useCartStore((s) => s.calculateGrandTotal());
  const paymentModalOpen = useCartStore((s) => s.paymentModalOpen);
  const closePaymentModal = useCartStore((s) => s.closePaymentModal);
  const selectedCounterId = useAuthStore((s) => s.selectedCounterId);
  const checkNow = useOnlineStore((s) => s.checkNow);
  const receiptShop = useReceiptShop();
  const { printReceipt } = useReceipt();

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const billKeyRef = useRef("");
  const savingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Fresh key per bill: regenerated every time the sheet opens for this cart.
  // Also re-check connectivity so the offline state is current, not last heartbeat.
  useEffect(() => {
    if (!paymentModalOpen) return;
    billKeyRef.current = newBillKey();
    setSaveError(null);
    void checkNow();
  }, [paymentModalOpen, checkNow]);

  const setError = (message: string | null) => {
    if (mountedRef.current) setSaveError(message);
  };

  const beginSave = (): boolean => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    return true;
  };

  const endSave = () => {
    savingRef.current = false;
    if (mountedRef.current) setSaving(false);
  };

  const fail = () => endSave();

  const completeSale = () => {
    closePaymentModal();
    clearCart();
  };

  const isQueued = (result: SavedOrder): boolean => result._queued === true;

  // Offline path: the sale is queued, so hand over a draft slip and say it will sync.
  const finishQueuedSale = (payments?: ReceiptPayment[], custName?: string) => {
    printReceipt({ custName, payments });
    showToast({
      title: "Sale queued offline",
      description: "Draft receipt printed. It will sync when you reconnect.",
      category: "offline",
      durationMs: 8_000,
    });
    recordRecentOnSale();
    endSave();
    completeSale();
  };

  const finishSettledSale = (orderNumber: string | undefined, payments?: ReceiptPayment[], custName?: string, phone?: string | null) => {
    printReceipt({ orderNumber, custName, phone, payments });
    recordRecentOnSale();
    endSave();
    completeSale();
  };

  // Cart item ids are shop-product ids. Send them as shopProductId; FEFO batch
  // selection stays server-side so the client never guesses a batch.
  const buildOrderItems = (): CheckoutOrderItem[] =>
    items.map((item) => {
      // The backend recomputes lineTotal = price × units and rejects drift.
      // Persisted carts can hold stale lines, so send the backend's own math.
      const units = item.weight && item.weight > 0 ? item.weight : item.quantity;
      const lineTotal = !item.isCustom && units && units > 0 ? Math.round(item.price * units * 100) / 100 : item.lineTotal;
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

  const saveOrder = async (
    paymentMethod: PaymentMethod,
    extra?: { customerName?: string; customerPhone?: string; creditDays?: number; splitCash?: number; splitUpi?: number }
  ): Promise<SavedOrder | null> => {
    if (items.length === 0) return null;
    // Reuse the key across retries of this sheet so a retry can never double-bill.
    if (!billKeyRef.current) billKeyRef.current = newBillKey();
    try {
      const orderItems = buildOrderItems();
      const netTotal = round2(Math.max(0, orderItems.reduce((s, i) => s + i.lineTotal, 0) - discount));
      const order = await createOrder(
        {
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
        },
        { idempotencyKey: billKeyRef.current }
      );
      setError(null);
      return order as unknown as SavedOrder;
    } catch (e) {
      setError(`${errorMessage(e, "Save failed")} — safe to retry, this bill won't be charged twice.`);
      return null;
    }
  };

  /**
   * Pickup-settlement path: collects payment against the loaded online order.
   * Same row → delivered; no new bill, no stock movement, frozen total.
   */
  const settlePickup = async (paymentMethod: "cash" | "upi" | "split", extra?: { splitCash?: number; splitUpi?: number }) => {
    if (!pickupOrder || items.length === 0) return null;
    try {
      const order = (await settleOrder(pickupOrder.id, {
        paymentMethod,
        counterId: selectedCounterId ?? undefined,
        splitCash: extra?.splitCash,
        splitUpi: extra?.splitUpi,
      })) as unknown as { orderNumber?: string };
      setError(null);
      return order;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Order changed under us (settled elsewhere / cancelled) — reload truth.
        try {
          const fresh = await fetchOrder(pickupOrder.id);
          if (String(fresh.status).toLowerCase() === "delivered") {
            setError("Already collected — this order shows delivered. Hand over nothing more.");
          } else if (String(fresh.status).toLowerCase() === "cancelled") {
            setError("Order was cancelled — stock was released. Unload and bill as a normal sale if the customer still wants the items.");
            unloadPickupOrder();
          } else {
            setError("Order changed while collecting — re-check it in Pickup order and retry.");
          }
        } catch {
          setError(errorMessage(e, "Settle conflict — retry."));
        }
        return null;
      }
      setError(`${errorMessage(e, "Settle failed")} — safe to retry, nothing was charged twice.`);
      return null;
    }
  };

  const payCash = async (cashReceived: number) => {
    if (items.length === 0 || !beginSave()) return;
    const payments = derivePayments({ paymentMethod: "cash", total: grandTotal, cashReceived });
    if (pickupOrder) {
      const settled = await settlePickup("cash");
      if (!settled) return fail();
      finishSettledSale(settled.orderNumber, payments);
      return;
    }
    const saved = await saveOrder("cash");
    if (!saved) return fail();
    if (isQueued(saved)) return finishQueuedSale(payments);
    finishSettledSale(saved.orderNumber, payments);
  };

  const payUpi = async () => {
    if (items.length === 0 || !beginSave()) return;
    const upiId = receiptShop?.upiId;
    const payments = derivePayments({ paymentMethod: "upi", total: grandTotal, upiId });
    if (pickupOrder) {
      const settled = await settlePickup("upi");
      if (!settled) return fail();
      finishSettledSale(settled.orderNumber, payments);
      return;
    }
    const saved = await saveOrder("upi");
    if (!saved) return fail();
    if (isQueued(saved)) return finishQueuedSale(payments);
    finishSettledSale(saved.orderNumber, payments);
  };

  const payKhata = async ({ name, phone, creditDays }: KhataDetails) => {
    if (!name || pickupOrder || items.length === 0 || !beginSave()) return;
    const saved = await saveOrder("khata", { customerName: name, customerPhone: phone, creditDays });
    if (!saved) return fail();
    const payments = derivePayments({ paymentMethod: "khata", total: grandTotal, customerName: name });
    if (isQueued(saved)) return finishQueuedSale(payments, name);
    const savedCustomer = saved.customer;
    if (savedCustomer && typeof savedCustomer === "object") {
      const normalized = {
        ...savedCustomer,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      } as unknown as typeof currentCustomer;
      setCurrentCustomer(normalized);
    }
    finishSettledSale(saved.orderNumber, payments, name, phone);
  };

  const paySplit = async (cash: number, upi: number) => {
    if (Math.abs(cash + upi - grandTotal) > 0.01 || items.length === 0 || !beginSave()) return;
    const payments = derivePayments({ paymentMethod: "split", cashAmount: cash, upiAmount: upi, total: grandTotal, upiId: receiptShop?.upiId });
    const splitLabel = `Split: Cash ${formatINR(cash)} + UPI ${formatINR(upi)}`;
    const custName = currentCustomer?.name ? `${currentCustomer.name} (${splitLabel})` : splitLabel;
    if (pickupOrder) {
      const settled = await settlePickup("split", { splitCash: cash, splitUpi: upi });
      if (!settled) return fail();
      finishSettledSale(settled.orderNumber, payments, custName);
      return;
    }
    const saved = await saveOrder("split", { splitCash: cash, splitUpi: upi });
    if (!saved) return fail();
    if (isQueued(saved)) return finishQueuedSale(payments);
    finishSettledSale(saved.orderNumber, payments, custName);
  };

  const gstActive = !pickupOrder && receiptShop?.gstEnabled === true && (Number(receiptShop?.gstRate) || 0) > 0;

  return {
    saving,
    saveError,
    grandTotal,
    gstActive,
    upiId: receiptShop?.upiId,
    payeeName: receiptShop?.receiptName || receiptShop?.name,
    payCash,
    payUpi,
    payKhata,
    paySplit,
  };
}
