"use client";

import { useAuthStore } from "@/store/authStore";
import PosShell from "@/components/pos/PosShell";
import AdminShell from "@/components/admin/AdminShell";
import HeldBillsDialog from "@/components/pos/HeldBillsDialog";

/**
 * Shell switch for billing routes: staff get the kiosk chrome,
 * owners get the admin console chrome around the SAME billing content.
 * (SUPER_ADMIN never reaches here — AuthGuard bounces to /admin.)
 * HeldBillsDialog is mounted here (not per-page) so the top-strip Held
 * pill works on every billing route in both shells.
 */
export default function PosShellSelector({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((s) => s.user?.role);
  const shell = role === "SHOP_OWNER" ? <AdminShell>{children}</AdminShell> : <PosShell>{children}</PosShell>;
  return (
    <>
      {shell}
      <HeldBillsDialog />
    </>
  );
}
