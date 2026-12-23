"use client";

import { useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { formatINR, formatUPIPaymentUrl } from "@/lib/utils";

type UpiPanelProps = {
  grandTotal: number;
  upiId?: string | null;
  payeeName?: string | null;
  offline: boolean;
  saving: boolean;
  registerConfirm: (fn: () => void) => void;
  onPay: () => void;
};

export function UpiPanel({ grandTotal, upiId, payeeName, offline, saving, registerConfirm, onPay }: UpiPanelProps) {
  const url = formatUPIPaymentUrl(grandTotal, upiId, payeeName);

  const handlePay = () => {
    if (saving) return;
    onPay();
  };

  useEffect(() => {
    registerConfirm(handlePay);
  });

  return (
    <div className="space-y-3 rounded-md border p-4 text-center">
      <div className="text-[13px] font-semibold">UPI QR</div>
      <div className="text-[24px] font-black tracking-tight tabular-nums">{formatINR(grandTotal)}</div>
      {upiId ? (
        <div role="img" aria-label={`UPI QR to pay ${formatINR(grandTotal)} to ${upiId}`} className="mx-auto w-fit rounded-lg bg-white p-3">
          <QRCodeSVG value={url} size={168} marginSize={2} />
        </div>
      ) : (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11px] leading-snug text-destructive">
          No UPI ID configured. Add one in receipt settings before showing a QR.
        </div>
      )}
      <div className="text-xs text-muted-foreground">
        Scan to pay {formatINR(grandTotal)}
        {upiId ? ` · ${upiId}` : ""}
      </div>
      <Button type="button" variant="outline" onClick={() => window.open(url, "_blank")} disabled={!upiId} className="w-full h-10 text-sm">
        Open UPI app
      </Button>
      <div className="sticky bottom-0 bg-background/95 pt-1 backdrop-blur">
        <Button
          type="button"
          onClick={handlePay}
          disabled={saving}
          title={saving ? "Processing…" : undefined}
          size="sm"
          className="w-full bg-blue-600 hover:bg-blue-700 text-white dark:bg-blue-600 dark:hover:bg-blue-700 dark:text-white h-11 text-sm"
        >
          <span className="font-bold">{saving ? "Saving…" : offline ? "Queue offline UPI sale" : "Payment received"}</span>
          <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold">Enter</span>
        </Button>
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">Confirm only after the payment shows in your UPI app.</p>
    </div>
  );
}
