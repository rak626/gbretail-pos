"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatINR } from "@/lib/utils";
import { round2 } from "@/lib/receipt/tax";

type CashPanelProps = {
  grandTotal: number;
  offline: boolean;
  saving: boolean;
  registerConfirm: (fn: () => void) => void;
  onPay: (cashReceived: number) => void;
};

export function CashPanel({ grandTotal, offline, saving, registerConfirm, onPay }: CashPanelProps) {
  const [cashReceived, setCashReceived] = useState(grandTotal.toFixed(2));
  const received = round2(parseFloat(cashReceived) || 0);
  const change = round2(received - grandTotal);
  const insufficient = received < grandTotal;

  const handlePay = () => {
    if (saving || insufficient) return;
    onPay(received);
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
      className="space-y-2.5 rounded-md border p-3"
    >
      <div className="space-y-1.5">
        <Label htmlFor="cash-received" className="text-[13px] font-semibold">
          Cash Received (₹)
        </Label>
        <Input
          id="cash-received"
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
        <span className={`font-semibold tabular-nums ${change >= 0 ? "text-success" : "text-destructive"}`}>{formatINR(change)}</span>
      </div>
      <div className="sticky bottom-0 bg-background/95 pt-1 backdrop-blur">
        <Button
          type="submit"
          disabled={saving || insufficient}
          title={saving ? "Processing…" : undefined}
          size="sm"
          className="w-full h-11 text-sm bg-green-700 text-white hover:bg-green-800 dark:bg-green-700 dark:hover:bg-green-800"
        >
          <span className="font-bold">{saving ? "Saving…" : offline ? "Queue offline sale" : "Complete Cash Payment"}</span>
          <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold">Enter</span>
        </Button>
      </div>
    </form>
  );
}
