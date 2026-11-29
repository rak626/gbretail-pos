"use client";

import { useEffect } from "react";
import { showToast } from "@/components/toast";
import { toastAlert } from "@/lib/userFacingError";

/**
 * React error boundaries only catch render errors. These listeners cover the
 * rest (async callbacks, timers, event handlers) and route everything through
 * the same safe-message mapper as the rest of the UI.
 */
export default function GlobalErrorHandler() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      // Resource load failures have no exception — don't turn a broken image into an alert.
      if (!event.error) return;
      event.preventDefault();
      showToast(toastAlert(event.error, "Unexpected error"));
    };

    const onRejection = (event: Event) => {
      event.preventDefault();
      showToast(toastAlert((event as PromiseRejectionEvent).reason, "Unexpected error"));
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
