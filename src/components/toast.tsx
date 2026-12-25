"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Clock3, Info, LockKeyhole, WifiOff, X } from "lucide-react";
import type { ErrorCategory } from "@/lib/userFacingError";

export type ToastRequest = {
  title: string;
  description?: string;
  category?: ErrorCategory | "success";
  durationMs?: number;
  /** Optional inline action, e.g. Undo after a destructive change. */
  action?: { label: string; onClick: () => void };
};

type ToastItem = ToastRequest & { id: number };

const TOAST_EVENT = "gbretail:toast";
const DEFAULT_DURATION_MS = 6_000;
const MAX_VISIBLE = 3;
let nextId = 1;

/** Callable from React components and from non-React modules (stores, sync jobs). */
export function showToast(request: ToastRequest): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ToastRequest>(TOAST_EVENT, { detail: request }));
}

const ICONS: Record<string, typeof AlertCircle> = {
  success: CheckCircle2,
  offline: WifiOff,
  timeout: Clock3,
  auth: LockKeyhole,
  "not-found": Info,
};

/** Mount once near the app root. Non-modal, stacked, auto-dismissing notices. */
export function ToastViewport() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const onToast = (event: Event) => {
      const request = (event as CustomEvent<ToastRequest>).detail;
      const id = nextId++;
      setToasts((current) => [...current.slice(-(MAX_VISIBLE - 1)), { ...request, id }]);
      const timer = setTimeout(() => {
        setToasts((current) => current.filter((t) => t.id !== id));
        timers.current.delete(id);
      }, request.durationMs ?? DEFAULT_DURATION_MS);
      timers.current.set(id, timer);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      timers.current.forEach(clearTimeout);
      timers.current.clear();
    };
  }, []);

  const dismiss = (id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((t) => t.id !== id));
  };

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2"
      role="region"
      aria-label="Notifications"
    >
      {toasts.map((toast) => {
        const Icon = ICONS[toast.category ?? "unknown"] ?? AlertCircle;
        const isError = toast.category !== "success";
        return (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className="pointer-events-auto flex items-start gap-2 rounded-lg border bg-card p-3 text-card-foreground shadow-lg"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${isError ? "text-destructive" : "text-primary"}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">{toast.title}</p>
              {toast.description && <p className="mt-0.5 text-xs text-muted-foreground">{toast.description}</p>}
              {toast.action && (
                <button
                  type="button"
                  className="mt-1 text-xs font-semibold text-primary hover:underline"
                  onClick={() => {
                    toast.action?.onClick();
                    dismiss(toast.id);
                  }}
                >
                  {toast.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => dismiss(toast.id)}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
