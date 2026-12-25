"use client";

import { useEffect, useCallback } from "react";
import { SHORTCUTS, findShortcut, BLOCKED_KEYS } from "@/config/shortcuts.config";
import { useCartStore } from "@/store/cartStore";
import { clearCartWithUndo } from "@/lib/cartActions";

/** Land on the active line's qty value (↑/↓ then move between lines). */
function focusBillLine() {
  const target =
    document.querySelector<HTMLElement>('[data-bill-line][data-active="true"] [data-bill-value]') ??
    document.querySelector<HTMLElement>("[data-bill-line] [data-bill-value]") ??
    document.querySelector<HTMLElement>("[data-bill-line] button:not([disabled]), [data-bill-line] input");
  target?.focus();
}

export function useKeyboardShortcuts() {
  // Browsers reserve F6 (focus cycling / caret browsing): claim it in the
  // capture phase so preventDefault runs before the browser default, even
  // though the main handler below is bubble-phase. Alt+B is the alias for
  // browsers that never deliver F6 to the page at all.
  useEffect(() => {
    const onCaptureKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "F6") return;
      e.preventDefault();
      if (!useCartStore.getState().paymentModalOpen) focusBillLine();
    };
    window.addEventListener("keydown", onCaptureKeyDown, true);
    return () => window.removeEventListener("keydown", onCaptureKeyDown, true);
  }, []);
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inField = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";

      // Billing F-keys belong to the billing screen — never fire behind the
      // payment modal (it owns 1–4 / Enter / Esc while open).
      if (useCartStore.getState().paymentModalOpen) return;

      // F-keys work everywhere (even inside search) — this is what the POS UI advertises.
      // F2 = focus product search, F3 = select customer, F4 = hold,
      // F6 / Alt+B = focus active bill line,
      // Shift+P = pickup orders (F5 deliberately unused — it's browser refresh),
      // F8 = clear, F9 = pay, ? = shortcut help.
      // NOTE: billing-only — this hook mounts solely in (pos)/page.
      if (e.key === "F2") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("focus-search"));
        return;
      }
      if (e.key === "F3") {
        e.preventDefault();
        useCartStore.getState().openAddCustomerModal();
        return;
      }
      if (e.key === "F4") {
        e.preventDefault();
        const s = useCartStore.getState();
        // Empty cart → view held bills instead of parking an empty one.
        if (s.items.length === 0 && s.heldOrders.length > 0) {
          window.dispatchEvent(new CustomEvent("open-held-bills"));
          return;
        }
        s.holdOrder();
        return;
      }
      if (e.key === "F6" || (e.altKey && e.code === "KeyB")) {
        e.preventDefault();
        focusBillLine();
        return;
      }
      // Shift+P opens pickup orders even from the search box (F-keys section
      // behavior) — F5 is avoided because it's the browser refresh key.
      if (e.shiftKey && e.code === "KeyP") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("open-pickup-orders"));
        return;
      }
      if (e.key === "F8") {
        e.preventDefault();
        const s = useCartStore.getState();
        if (s.items.length === 0) return;
        clearCartWithUndo();
        return;
      }
      if (e.key === "F9") {
        e.preventDefault();
        const s = useCartStore.getState();
        if (s.items.length === 0) return;
        s.openPaymentModal();
        return;
      }
      if ((e.key === "?" || (e.shiftKey && e.code === "Slash")) && !inField) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("open-shortcut-help"));
        return;
      }
      if (inField) return;

      const key = e.code;
      const shift = e.shiftKey;

      const shortcut = findShortcut(key, shift);
      if (!shortcut) return;

      if (BLOCKED_KEYS.has(key) && !shift) return;

      e.preventDefault();

      // Use fresh state on every keypress — no stale closure over store.
      const store = useCartStore.getState();
      switch (shortcut.label) {
        case "Hold Order":
          if (store.items.length === 0 && store.heldOrders.length > 0) {
            window.dispatchEvent(new CustomEvent("open-held-bills"));
          } else {
            store.holdOrder();
          }
          break;
        case "Add Discount":
          // Focus discount input instead of no-op applyDiscount(0).
          window.dispatchEvent(new CustomEvent("focus-discount"));
          break;
        case "Custom Item":
          store.openCustomModal();
          break;
        case "UPI":
        case "Khata Lookup":
        case "Print":
        case "Cash":
        case "Khata":
          // Payment modal lets user pick final method; hint it via event detail.
          window.dispatchEvent(new CustomEvent("open-payment", { detail: shortcut.label }));
          store.openPaymentModal();
          break;
      }
    },
    []
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);
}
