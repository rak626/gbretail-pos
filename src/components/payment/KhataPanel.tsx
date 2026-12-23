"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatINR } from "@/lib/utils";
import type { KhataDetails } from "./useCheckout";

type KhataPanelProps = {
  grandTotal: number;
  currentCustomer: { name?: string; phone?: string | null } | null;
  offline: boolean;
  saving: boolean;
  registerConfirm: (fn: () => void) => void;
  onPay: (details: KhataDetails) => void;
};

function creditDaysFor(term: "7" | "15" | "30" | "custom", customDays: string): number {
  if (term === "7") return 7;
  if (term === "30") return 30;
  if (term === "custom") {
    const n = parseInt(customDays, 10);
    return isNaN(n) || n < 1 ? 0 : Math.min(365, n);
  }
  return 15;
}

export function KhataPanel({ grandTotal, currentCustomer, offline, saving, registerConfirm, onPay }: KhataPanelProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [creditTerm, setCreditTerm] = useState<"7" | "15" | "30" | "custom">("15");
  const [customDays, setCustomDays] = useState("");

  const name = customerName.trim() || currentCustomer?.name?.trim() || "";
  const phone = customerPhone.trim() || currentCustomer?.phone || "";
  const creditDays = creditDaysFor(creditTerm, customDays);
  const customInvalid = creditTerm === "custom" && creditDays < 1;

  const handlePay = () => {
    if (!name || saving || customInvalid) return;
    onPay({ name, phone, creditDays });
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
      <Label htmlFor="khata-name" className="text-[13px] font-semibold">
        Khata (Credit)
      </Label>
      <Input id="khata-name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={currentCustomer?.name ?? "Customer name"} className="h-11 text-[15px]" />
      <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder={currentCustomer?.phone ?? "Phone number"} type="tel" className="h-11 text-[15px]" />
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground">Credit term</Label>
        <div className="grid grid-cols-4 gap-2">
          {(["7", "15", "30", "custom"] as const).map((t) => (
            <Button key={t} type="button" variant={creditTerm === t ? "default" : "outline"} size="sm" className="h-9 text-[13px] px-1" onClick={() => setCreditTerm(t)}>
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
          Due:{" "}
          {(() => {
            if (!creditDays) return "— select term";
            const due = new Date();
            due.setHours(0, 0, 0, 0);
            due.setDate(due.getDate() + creditDays);
            return `${creditDays} days → ${due.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`;
          })()}
        </div>
      </div>
      <div className="sticky bottom-0 bg-background/95 pt-1 backdrop-blur">
        <Button
          type="submit"
          disabled={saving || !name || customInvalid}
          title={saving ? "Processing…" : undefined}
          variant="secondary"
          size="sm"
          className="w-full bg-violet-600 hover:bg-violet-700 text-white dark:bg-violet-600 h-11 text-sm"
        >
          {saving ? "Saving…" : offline ? "Queue khata offline" : `Add to Khata — ${formatINR(grandTotal)}`}
          <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold">Enter</span>
        </Button>
      </div>
    </form>
  );
}
