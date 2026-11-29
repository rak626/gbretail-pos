import { ApiError } from "@/lib/apiClient";

/**
 * Single translation layer between errors and the UI.
 *
 * Server error text is diagnostic, not copy: it can contain Prisma messages,
 * SQL details or internal configuration hints. Nothing from `error.message`
 * ever reaches a rendered string — maps here are keyed by status/code only.
 */

export type ErrorCategory =
  | "auth"
  | "permission"
  | "validation"
  | "not-found"
  | "conflict"
  | "rate-limited"
  | "offline"
  | "timeout"
  | "server"
  | "unavailable"
  | "unknown";

export type UserFacingError = {
  category: ErrorCategory;
  title: string;
  message: string;
  retryable: boolean;
};

const TITLES: Record<ErrorCategory, string> = {
  auth: "Sign in required",
  permission: "Not allowed",
  validation: "Check the details",
  "not-found": "Not found",
  conflict: "Already changed",
  "rate-limited": "Too many attempts",
  offline: "Connection problem",
  timeout: "Taking too long",
  server: "Something went wrong",
  unavailable: "Service unavailable",
  unknown: "Couldn't complete that",
};

type Rule = { category: ErrorCategory; message: string; retryable: boolean };

const CODE_RULES: Record<string, Rule> = {
  // Generic codes emitted by the backend's central error handler.
  VALIDATION: { category: "validation", message: "Check the details and try again.", retryable: false },
  CONFLICT: { category: "conflict", message: "This conflicts with existing data. Refresh and try again.", retryable: false },
  INTERNAL_ERROR: { category: "server", message: "Something went wrong on our side. Try again.", retryable: true },

  // Auth — never retryable; the user has to sign in again or ask an admin.
  ACCOUNT_DISABLED: { category: "auth", message: "This account is disabled. Contact your shop owner.", retryable: false },
  SHOP_DISABLED: { category: "auth", message: "This shop is disabled. Contact the administrator.", retryable: false },
  SESSION_REVOKED: { category: "auth", message: "Your session ended. Sign in again.", retryable: false },
  REUSE_DETECTED: { category: "auth", message: "For your security, all sessions were ended. Sign in again.", retryable: false },
  TOKEN_EXPIRED: { category: "auth", message: "Your session expired. Sign in again.", retryable: false },
  UNAUTHORIZED: { category: "auth", message: "Sign in again to continue.", retryable: false },
  FORBIDDEN: { category: "permission", message: "You don't have permission to do this.", retryable: false },
  NO_SHOP: { category: "permission", message: "Your account isn't linked to a shop. Contact your administrator.", retryable: false },
  NO_COUNTER: { category: "permission", message: "No counter is assigned to your account. Ask your owner to assign one.", retryable: false },
  PICKUP_DISABLED: { category: "permission", message: "Pickup isn't enabled for this shop. Contact your administrator.", retryable: false },
  DELIVERY_DISABLED: { category: "permission", message: "Delivery isn't enabled for this shop. Contact your administrator.", retryable: false },

  // Validation — the user can correct these and resubmit.
  INVALID_JSON: { category: "validation", message: "Check the details and try again.", retryable: false },
  INVALID_CURSOR: { category: "validation", message: "That list can't be loaded. Reload the page.", retryable: false },
  CURSOR_UNSUPPORTED: { category: "validation", message: "That filter can't be combined with this list. Change the filter and retry.", retryable: false },
  INVALID_IDEMPOTENCY_KEY: { category: "validation", message: "Check the bill reference and try again.", retryable: false },
  IMMUTABLE_FIELD: { category: "validation", message: "That field can't be changed. Edit a different field.", retryable: false },
  RANGE_TOO_LARGE: { category: "validation", message: "That date range is too long. Choose a shorter range.", retryable: false },
  MIN_ORDER: { category: "validation", message: "The order doesn't meet the minimum amount. Check the order and try again.", retryable: false },
  PAYLOAD_TOO_LARGE: { category: "validation", message: "That file is too large. Keep it under 1 MB.", retryable: false },
  RATE_LIMITED: { category: "rate-limited", message: "Too many attempts. Wait a moment and try again.", retryable: true },

  // Conflicts — refresh or choose a different value.
  PHONE_TAKEN: { category: "conflict", message: "That phone number is already saved. Choose the existing customer or use a different number.", retryable: false },
  PHONE_TAKEN_CROSS_SHOP: { category: "conflict", message: "That phone number belongs to another shop. Contact your administrator.", retryable: false },
  EMAIL_TAKEN: { category: "conflict", message: "That email is already registered. Use a different email.", retryable: false },
  BARCODE_TAKEN: { category: "conflict", message: "That barcode is already in use. Use a different barcode.", retryable: false },
  INSUFFICIENT_STOCK: { category: "conflict", message: "There isn't enough stock for this bill. Check quantities and retry.", retryable: false },
  ALREADY_ENABLED: { category: "conflict", message: "That product is already enabled at this shop.", retryable: false },
  REFERENCED: { category: "conflict", message: "That record is in use. Disable it instead of deleting it.", retryable: false },
  BATCH_REFERENCED: { category: "conflict", message: "That batch is linked to a stock transfer and can't be deleted.", retryable: false },
  LEDGER_LINKED: { category: "conflict", message: "That bill has khata entries. Settle or delete them first.", retryable: false },
  BAD_STATUS: { category: "conflict", message: "That action isn't available for this record's current status.", retryable: false },
  BAD_TRANSITION: { category: "conflict", message: "That status change isn't allowed. Refresh and check the order.", retryable: false },
  NOT_SETTLABLE: { category: "conflict", message: "This order can't be collected in its current state. Check it and try again.", retryable: false },
  NOT_CANCELLABLE: { category: "conflict", message: "This order can't be cancelled in its current state.", retryable: false },
  NOT_ONLINE: { category: "conflict", message: "This action is only for online orders.", retryable: false },
  KHATA_NOT_ALLOWED: { category: "conflict", message: "Khata isn't allowed for pickup collection. Use cash or UPI.", retryable: false },
  SETTLE_CONFLICT: { category: "conflict", message: "This order changed while you were collecting it. Re-check it and try again.", retryable: true },
  IDEMPOTENT_REPLAY_VOIDED: { category: "conflict", message: "This record was already voided. Refresh the list.", retryable: false },
  IDEMPOTENCY_KEY_REUSED: { category: "conflict", message: "This request was already used for a different record. Start a new one.", retryable: false },
  NOT_FOUND: { category: "not-found", message: "We couldn't find that record. It may have been removed.", retryable: false },

  // Service state — retryable, but never expose configuration details.
  DB_NOT_CONFIGURED: { category: "unavailable", message: "The service is temporarily unavailable. Try again later.", retryable: true },
};

const STATUS_RULES: Record<number, Rule> = {
  400: { category: "validation", message: "Check the details and try again.", retryable: false },
  401: { category: "auth", message: "Sign in again to continue.", retryable: false },
  403: { category: "permission", message: "You don't have permission to do this.", retryable: false },
  404: { category: "not-found", message: "We couldn't find that record. It may have been removed.", retryable: false },
  409: { category: "conflict", message: "This conflicts with existing data. Refresh and try again.", retryable: false },
  413: { category: "validation", message: "That file is too large. Keep it under 1 MB.", retryable: false },
  422: { category: "validation", message: "Check the details and try again.", retryable: false },
  429: { category: "rate-limited", message: "Too many attempts. Wait a moment and try again.", retryable: true },
  503: { category: "unavailable", message: "The service is temporarily unavailable. Try again later.", retryable: true },
};

const SERVER_RULE: Rule = { category: "server", message: "Something went wrong on our side. Try again.", retryable: true };
const OFFLINE_RULE: Rule = { category: "offline", message: "Check your connection and try again.", retryable: true };
const TIMEOUT_RULE: Rule = { category: "timeout", message: "The server took too long. Try again.", retryable: true };

function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && (error as { name?: unknown }).name === "AbortError";
}

function isNetworkError(error: unknown): boolean {
  if (!(error instanceof TypeError)) return false;
  return /fetch|network|load failed/i.test(error.message ?? "");
}

function ruleToError(rule: Rule): UserFacingError {
  return { ...rule, title: TITLES[rule.category] };
}

/** Translate any thrown value into a message safe to render. */
export function toUserFacingError(error: unknown, fallback = "Something went wrong. Try again."): UserFacingError {
  if (isAbortError(error)) return ruleToError(TIMEOUT_RULE);
  if (isNetworkError(error)) return ruleToError(OFFLINE_RULE);

  if (error instanceof ApiError) {
    const rule = (error.code && CODE_RULES[error.code]) || STATUS_RULES[error.status] || (error.status >= 500 ? SERVER_RULE : undefined);
    if (rule) return ruleToError(rule);
  }

  return { category: "unknown", title: TITLES.unknown, message: fallback, retryable: false };
}

/** Convenience for existing `setError(...)` string state. */
export function errorMessage(error: unknown, fallback?: string): string {
  return toUserFacingError(error, fallback).message;
}

/** Props for the shared AlertDialog in `confirm-dialog.tsx`. */
export function errorAlert(error: unknown, fallbackTitle?: string): { title: string; description: string; danger: true } {
  const mapped = toUserFacingError(error);
  return {
    title: mapped.category === "unknown" && fallbackTitle ? fallbackTitle : mapped.title,
    description: mapped.message,
    danger: true,
  };
}

/** Props for a non-blocking toast (see `components/toast.tsx`). */
export function toastAlert(error: unknown, fallbackTitle?: string): {
  title: string;
  description: string;
  category: ErrorCategory;
} {
  const mapped = toUserFacingError(error);
  return {
    title: mapped.category === "unknown" && fallbackTitle ? fallbackTitle : mapped.title,
    description: mapped.message,
    category: mapped.category,
  };
}

/**
 * Use at component/error boundaries: keep the raw error in the dev console,
 * render only the mapped result. Production never logs diagnostic text.
 */
export function reportError(error: unknown, context?: string): UserFacingError {
  const mapped = toUserFacingError(error);
  if (process.env.NODE_ENV === "development") {
    console.error(`[ui-error${context ? `:${context}` : ""}]`, error);
  }
  return mapped;
}
