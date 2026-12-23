"use client";

import { useEffect } from "react";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { initializeOfflineDetection, useCartStore } from "@/store/cartStore";
import { useAuthStore } from "@/store/authStore";
import ProductWorkspace from "@/components/pos/ProductWorkspace";
import BillPanel from "@/components/pos/BillPanel";
import PosShortcutHelp from "@/components/pos/PosShortcutHelp";
import LooseItemModal from "@/components/LooseItemModal";
import CustomItemModal from "@/components/CustomItemModal";
import PaymentDialog from "@/components/payment/PaymentDialog";
import AddCustomerDialog from "@/components/AddCustomerDialog";

export default function Home() {
  const looseItemModalOpen = useCartStore((s) => s.looseItemModalOpen);
  const customItemModalOpen = useCartStore((s) => s.customItemModalOpen);
  const paymentModalOpen = useCartStore((s) => s.paymentModalOpen);
  const actor = useAuthStore((s) => s.user);
  const selectedCounterId = useAuthStore((s) => s.selectedCounterId);
  // Login hard-blocks counter-less staff, but legacy sessions can predate the
  // assignment — show guidance instead of a dead POS.
  const counterBlocked =
    actor?.role === "STAFF" && !selectedCounterId && !(actor as any)?.counterId;

  useEffect(() => {
    const cleanup = initializeOfflineDetection();
    // Warm up API — check health via backend, fallback silently if DB not configured
    const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
    fetch(`${base}/api/health`).catch(() => {});
    return cleanup;
  }, []);

  useKeyboardShortcuts();

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="grid min-h-0 flex-1 grid-cols-12 gap-0">
          {/* Left: search + full catalog workspace */}
          <div className="col-span-12 flex min-h-0 flex-col overflow-hidden bg-muted/40 p-3 lg:col-span-8 lg:border-r">
            <ProductWorkspace counterBlocked={counterBlocked} />
          </div>
          {/* Right: bill rail */}
          <div className="col-span-12 flex min-h-0 flex-col overflow-hidden border-t bg-muted/20 p-3 lg:col-span-4 lg:border-t-0">
            <BillPanel />
          </div>
        </div>
      </div>

      {looseItemModalOpen && <LooseItemModal />}
      {customItemModalOpen && <CustomItemModal />}
      {paymentModalOpen && <PaymentDialog />}
      <AddCustomerDialog />
      <PosShortcutHelp />
    </>
  );
}
