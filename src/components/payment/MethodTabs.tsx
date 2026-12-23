"use client";

import { Banknote, BookOpen, QrCode, Wallet, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/utils";
import type { PaymentMethod } from "./useCheckout";

type Method = { key: PaymentMethod; label: string; hint: string; badge: string; icon: LucideIcon };

type MethodTabsProps = {
  active: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
  pickup: boolean;
  grandTotal: number;
};

export function MethodTabs({ active, onChange, pickup, grandTotal }: MethodTabsProps) {
  const methods: Method[] = [
    { key: "cash", label: "Cash", hint: "Instant tender & change", badge: "1", icon: Banknote },
    { key: "upi", label: "UPI QR", hint: `Scan QR to pay ${formatINR(grandTotal)}`, badge: "2", icon: QrCode },
    ...(pickup ? [] : [{ key: "khata" as PaymentMethod, label: "Khata (Credit)", hint: "Add to khata", badge: "3", icon: BookOpen }]),
    { key: "split", label: "Split Bill", hint: "Cash + UPI", badge: "4", icon: Wallet },
  ];

  const moveFocus = (event: React.KeyboardEvent, index: number) => {
    const keys = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const last = methods.length - 1;
    let next = index;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else next = last;
    const method = methods[next];
    if (!method) return;
    onChange(method.key);
    document.getElementById(`payment-tab-${method.key}`)?.focus();
  };

  return (
    <div className="grid grid-cols-2 gap-2 content-start md:grid-cols-1" role="tablist" aria-label="Payment method" aria-orientation="vertical">
      {methods.map((method, index) => {
        const isActive = active === method.key;
        const Icon = method.icon;
        return (
          <Button
            key={method.key}
            id={`payment-tab-${method.key}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls="payment-panel"
            tabIndex={isActive ? 0 : -1}
            data-payment-method={method.key}
            variant={isActive ? "default" : "outline"}
            size="sm"
            onClick={(e) => {
              onChange(method.key);
              e.currentTarget.focus();
            }}
            onKeyDown={(e) => moveFocus(e, index)}
            className="h-auto w-full justify-between gap-2 px-3 py-3 text-left"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Icon className="size-5 shrink-0" />
              <span className="flex min-w-0 flex-col items-start gap-0.5">
                <span className="text-sm font-bold leading-tight">{method.label}</span>
                <span className="hidden max-w-full truncate text-[11px] font-normal opacity-80 sm:block">{method.hint}</span>
              </span>
            </span>
            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${isActive ? "bg-primary-foreground/20" : "bg-muted text-muted-foreground"}`}>{method.badge}</span>
          </Button>
        );
      })}
    </div>
  );
}
