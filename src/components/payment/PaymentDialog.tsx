"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCartStore } from "@/store/cartStore";
import { useOnlineStore } from "@/store/onlineStore";
import { formatINR } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MethodTabs } from "./MethodTabs";
import { CashPanel } from "./CashPanel";
import { UpiPanel } from "./UpiPanel";
import { KhataPanel } from "./KhataPanel";
import { SplitPanel } from "./SplitPanel";
import { useCheckout, type PaymentMethod } from "./useCheckout";
import { useReceipt } from "./useReceipt";

export default function PaymentDialog() {
  const { paymentModalOpen, closePaymentModal, items, currentCustomer, pickupOrder } = useCartStore();
  const online = useOnlineStore((s) => s.online);
  const offline = !online;
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const confirmRef = useRef<() => void>(() => undefined);
  const registerConfirm = useCallback((fn: () => void) => {
    confirmRef.current = fn;
  }, []);
  const { saving, saveError, grandTotal, gstActive, upiId, payeeName, payCash, payUpi, payKhata, paySplit } = useCheckout();
  const { printReceipt } = useReceipt();

  // Method shortcuts and Ctrl/Meta/Alt+Enter confirm. Plain Enter is left to the
  // active panel's form so it cannot double-fire.
  useEffect(() => {
    if (!paymentModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey || e.altKey)) {
        e.preventDefault();
        confirmRef.current();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      const key = e.key.toLowerCase();
      const method: PaymentMethod | null = key === "1" ? "cash" : key === "2" ? "upi" : key === "3" ? "khata" : key === "4" ? "split" : null;
      if (!method || (method === "khata" && pickupOrder)) return;
      e.preventDefault();
      setPaymentMethod(method);
      // Move DOM focus too, so the focus ring follows and Tab enters the panel.
      document.querySelector<HTMLButtonElement>(`[data-payment-method="${method}"]`)?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paymentModalOpen, pickupOrder]);

  const firstItem = items[0];
  const firstItemSummary = firstItem
    ? `${firstItem.name} × ${firstItem.isCustom ? firstItem.unit : firstItem.is_loose || firstItem.weight ? (firstItem.weight ?? 0) : (firstItem.quantity ?? 1)}${items.length > 1 ? ` · +${items.length - 1} more` : ""}`
    : "";
  const grandTotalSubtext = [firstItemSummary, gstActive ? "(Incl. taxes)" : ""].filter(Boolean).join(" ");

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
              <div className="text-total font-black tracking-tight text-primary tabular-nums leading-tight">{formatINR(grandTotal)}</div>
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
            <MethodTabs active={paymentMethod} onChange={setPaymentMethod} pickup={Boolean(pickupOrder)} grandTotal={grandTotal} />

            <div id="payment-panel" role="tabpanel" aria-labelledby={`payment-tab-${paymentMethod}`} className="min-w-0">
              {paymentMethod === "cash" && (
                <CashPanel grandTotal={grandTotal} offline={offline} saving={saving} registerConfirm={registerConfirm} onPay={payCash} />
              )}
              {paymentMethod === "upi" && (
                <UpiPanel grandTotal={grandTotal} upiId={upiId} payeeName={payeeName} offline={offline} saving={saving} registerConfirm={registerConfirm} onPay={payUpi} />
              )}
              {!pickupOrder && paymentMethod === "khata" && (
                <KhataPanel grandTotal={grandTotal} currentCustomer={currentCustomer} offline={offline} saving={saving} registerConfirm={registerConfirm} onPay={payKhata} />
              )}
              {paymentMethod === "split" && (
                <SplitPanel grandTotal={grandTotal} offline={offline} saving={saving} registerConfirm={registerConfirm} onPay={paySplit} />
              )}
            </div>
          </div>
        </div>

        <div className="space-y-3 px-6 pb-5 pt-1">
          <div className="text-[11px] text-muted-foreground">1–4 Switch Method · Tab Next Field · Enter / Ctrl+Enter Confirm &amp; Pay · Esc Cancel</div>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => printReceipt({})} className="h-11 px-6 text-sm">
              Print Receipt Only
            </Button>
            <Button variant="outline" onClick={closePaymentModal} className="h-11 px-6 min-w-[110px] text-sm">
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
