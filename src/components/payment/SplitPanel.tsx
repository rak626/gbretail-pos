"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatINR } from "@/lib/utils";

type SplitPanelProps = {
  grandTotal: number;
  offline: boolean;
  saving: boolean;
  registerConfirm: (fn: () => void) => void;
  onPay: (cash: number, upi: number) => void;
};

export function SplitPanel({ grandTotal, offline, saving, registerConfirm, onPay }: SplitPanelProps) {
  const [splitCash, setSplitCash] = useState("");
  const [splitUpi, setSplitUpi] = useState("");
  const cash = parseFloat(splitCash) || 0;
  const upi = parseFloat(splitUpi) || 0;
  const balanced = cash >= 0 && upi >= 0 && Math.abs(cash + upi - grandTotal) <= 0.01;

  const handlePay = () => {
    if (saving || !balanced) return;
    onPay(cash, upi);
  };

  useEffect(() => {
    registerConfirm(handlePay);
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handlePay();
      }}
      className="space-y-2 rounded-md border p-3"
    >
      <Label className="text-[13px] font-semibold">Split Bill (Cash + UPI)</Label>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1.5">
          <Label htmlFor="split-cash" className="text-xs text-muted-foreground">
            Cash
          </Label>
          <Input
            id="split-cash"
            type="number"
            value={splitCash}
            onChange={(e) => {
              const v = e.target.value;
              setSplitCash(v);
              const nextCash = parseFloat(v) || 0;
              setSplitUpi(nextCash ? Math.max(0, grandTotal - nextCash).toFixed(2) : "");
            }}
            placeholder="0.00"
            className="h-11 text-[15px] tabular-nums"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="split-upi" className="text-xs text-muted-foreground">
            UPI
          </Label>
          <Input
            id="split-upi"
            type="number"
            value={splitUpi}
            onChange={(e) => {
              const v = e.target.value;
              setSplitUpi(v);
              const nextUpi = parseFloat(v) || 0;
              setSplitCash(nextUpi ? Math.max(0, grandTotal - nextUpi).toFixed(2) : "");
            }}
            placeholder="0.00"
            className="h-11 text-[15px] tabular-nums"
          />
        </div>
      </div>
      <div className="text-xs text-center text-muted-foreground tabular-nums">
        Cash {formatINR(cash)} + UPI {formatINR(upi)} = {formatINR(cash + upi)} / {formatINR(grandTotal)}
      </div>
      <div className="sticky bottom-0 bg-background/95 pt-1 backdrop-blur">
        <Button
          type="submit"
          disabled={saving || !balanced}
          title={saving ? "Processing…" : undefined}
          size="sm"
          className="w-full bg-gradient-to-r from-primary to-blue-600 text-white hover:opacity-90 h-11 text-sm"
        >
          {saving ? "Saving…" : offline ? "Queue split offline" : "Pay Split Bill"}
          <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold">Enter</span>
        </Button>
      </div>
    </form>
  );
}
