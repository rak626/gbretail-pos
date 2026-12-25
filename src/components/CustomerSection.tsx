"use client";

import { useState } from "react";
import { useCartStore } from "@/store/cartStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Kbd } from "@/components/ui/kbd";
import { User, Phone, Users, Eye, ScanBarcode, UserRound } from "lucide-react";
import CustomerDrawer from "@/components/customers/CustomerDrawer";

export default function CustomerSection({ compact, hideScan }: { compact?: boolean; hideScan?: boolean }) {
  const { currentCustomer, setCurrentCustomer, openAddCustomerModal } = useCartStore();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isWalking = !currentCustomer;

  return (
    <>
      <div className={compact ? "flex items-center justify-between gap-2 py-1.5 px-3" : "flex items-center justify-between gap-3 py-2 px-2.5"}>
        {/* Left: icon + name */}
        <div className={compact ? "flex items-center gap-2 min-w-0 flex-1" : "flex items-center gap-3 min-w-0 flex-1"}>
          <div className={compact ? "flex size-9 shrink-0 items-center justify-center rounded-card border bg-card text-muted-foreground" : "flex size-10 shrink-0 items-center justify-center rounded-card border bg-card text-muted-foreground"}>
            <Users className={compact ? "w-4 h-4" : "w-4 h-4"} />
          </div>

          {isWalking ? (
            <div className="min-w-0 leading-tight">
              <div className={compact ? "font-medium text-body leading-none truncate" : "font-medium text-[14px] leading-none truncate"}>Walk-in Customer</div>
              <div className={compact ? "text-meta text-muted-foreground leading-none mt-0.5 flex items-center gap-1 min-w-0 whitespace-nowrap" : "text-xs text-muted-foreground leading-none mt-0.5 flex items-center gap-1"}> <span className="truncate">No Khata due</span> <Kbd className="inline-flex ml-0.5 shrink-0">F3</Kbd></div>
            </div>
          ) : (
            <button
              type="button"
              className="min-w-0 text-left flex-1 flex flex-col justify-center hover:opacity-80 transition-opacity"
              onClick={() => setDrawerOpen(true)}
              title="View customer details"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={compact ? "font-medium text-body leading-none truncate" : "font-medium text-[14px] leading-none truncate"}>{currentCustomer.name}</span>
                <Eye className="w-3 h-3 text-muted-foreground shrink-0 hidden sm:block" />
                {currentCustomer.balance > 0 && (
                  <Badge variant="destructive" className="text-[10px] h-4 px-1.5 ml-1 shrink-0">Due ₹{currentCustomer.balance.toFixed(0)}</Badge>
                )}
              </div>
              <div className={compact ? "flex items-center gap-1 text-meta text-muted-foreground leading-none mt-0.5 min-w-0" : "flex items-center gap-1.5 text-xs text-muted-foreground leading-none mt-0.5 min-w-0"}>
                {currentCustomer.phone ? (
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <Phone className="w-3 h-3 shrink-0" />
                    <span className="truncate">{currentCustomer.phone}</span>
                  </span>
                ) : (
                  <span className="truncate">No phone</span>
                )}
              </div>
            </button>
          )}
        </div>

        {/* Right: action */}
        <div className={compact ? "flex items-center gap-1.5 shrink-0" : "flex items-center gap-2 shrink-0"}>
          <Button
            variant="outline"
            size="sm"
            className={compact ? "h-9 w-9 rounded-control border p-0 shadow-none" : "h-9 rounded-control px-4 text-body font-medium border shadow-none gap-1.5"}
            onClick={openAddCustomerModal}
            title={isWalking ? "Select customer (F3)" : "Change customer (F3)"}
            aria-label={isWalking ? "Select customer" : "Change customer"}
          >
            {compact ? (
              <UserRound className="h-3.5 w-3.5" />
            ) : (
              <>
                {isWalking ? "Select customer" : "Change"}
                <Kbd className="inline-flex">F3</Kbd>
              </>
            )}
          </Button>
          {!hideScan && (
            <Button
              variant="outline"
              size="sm"
              className={compact ? "hidden lg:inline-flex gap-1 h-7 rounded-full px-2.5 text-xs font-medium border shadow-none" : "hidden lg:inline-flex gap-1.5 h-8 rounded-full px-3 text-sm font-medium border shadow-none"}
              onClick={() => window.dispatchEvent(new CustomEvent("focus-barcode"))}
            >
              <ScanBarcode className={compact ? "w-3.5 h-3.5" : "w-4 h-4"} /> Scan Barcode
            </Button>
          )}
        </div>
      </div>

      {currentCustomer && (
        <CustomerDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          customerId={currentCustomer.id}
          onUpdated={() => {}}
          onDeleted={() => {
            setCurrentCustomer(null);
          }}
          onRemoveFromBill={() => setCurrentCustomer(null)}
        />
      )}
    </>
  );
}
