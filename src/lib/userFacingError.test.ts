import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { errorAlert, errorMessage, reportError, toastAlert, toUserFacingError } from "@/lib/userFacingError";

const SERVER_LEAK = "P2014: foreign key constraint failed on field `orders.shopId`";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("toUserFacingError", () => {
  it("replaces a raw server exception with a generic server failure", () => {
    const result = toUserFacingError(new ApiError(SERVER_LEAK, 500, "PRODUCTION_CONFIG"));

    expect(result).toEqual({
      category: "server",
      title: "Something went wrong",
      message: "Something went wrong on our side. Try again.",
      retryable: true,
    });
    expect(JSON.stringify(result)).not.toContain("P2014");
  });

  it("maps session revocation to a sign-in message instead of the server text", () => {
    const result = toUserFacingError(new ApiError("Session reused — all sessions revoked, login again", 401, "REUSE_DETECTED"));

    expect(result.category).toBe("auth");
    expect(result.message).toBe("For your security, all sessions were ended. Sign in again.");
    expect(result.retryable).toBe(false);
  });

  it("maps a duplicate phone conflict to a specific customer-facing message", () => {
    const result = toUserFacingError(new ApiError("Customer with this phone already exists", 409, "PHONE_TAKEN"));

    expect(result.category).toBe("conflict");
    expect(result.message).toBe("That phone number is already saved. Choose the existing customer or use a different number.");
  });

  it("maps a stale settlement conflict to a re-check instruction", () => {
    const result = toUserFacingError(new ApiError(`Order changed while settling (now cancelled) — reloaded`, 409, "SETTLE_CONFLICT"));

    expect(result.category).toBe("conflict");
    expect(result.message).toBe("This order changed while you were collecting it. Re-check it and try again.");
  });

  it("maps rate limiting, oversized payloads and an unconfigured database", () => {
    expect(toUserFacingError(new ApiError("Too many attempts — try again in a minute", 429, "RATE_LIMITED"))).toMatchObject({
      category: "rate-limited",
      message: "Too many attempts. Wait a moment and try again.",
    });
    expect(toUserFacingError(new ApiError("Payload too large (max 1MB)", 413, "PAYLOAD_TOO_LARGE"))).toMatchObject({
      category: "validation",
      message: "That file is too large. Keep it under 1 MB.",
    });
    expect(toUserFacingError(new ApiError("Database not configured. Set DATABASE_URL", 503, "DB_NOT_CONFIGURED"))).toMatchObject({
      category: "unavailable",
      message: "The service is temporarily unavailable. Try again later.",
    });
  });

  it("falls back to a category message when an unknown code carries server text", () => {
    const byStatus: Array<[number, string, string]> = [
      [400, "validation", "Check the details and try again."],
      [401, "auth", "Sign in again to continue."],
      [403, "permission", "You don't have permission to do this."],
      [404, "not-found", "We couldn't find that record. It may have been removed."],
      [409, "conflict", "This conflicts with existing data. Refresh and try again."],
      [422, "validation", "Check the details and try again."],
      [502, "server", "Something went wrong on our side. Try again."],
    ];

    for (const [status, category, message] of byStatus) {
      const result = toUserFacingError(new ApiError(SERVER_LEAK, status, "SOME_NEW_BACKEND_CODE"));
      expect(result.category).toBe(category);
      expect(result.message).toBe(message);
      expect(JSON.stringify(result)).not.toContain("P2014");
    }
  });

  it("maps the generic and new codes emitted by the backend", () => {
    expect(toUserFacingError(new ApiError("Items required", 400, "VALIDATION"))).toMatchObject({
      category: "validation",
      message: "Check the details and try again.",
    });
    expect(toUserFacingError(new ApiError("Already used", 409, "CONFLICT"))).toMatchObject({
      category: "conflict",
      message: "This conflicts with existing data. Refresh and try again.",
    });
    expect(toUserFacingError(new ApiError("boom", 500, "INTERNAL_ERROR"))).toMatchObject({
      category: "server",
      message: "Something went wrong on our side. Try again.",
    });
    expect(toUserFacingError(new ApiError("No counter assigned", 403, "NO_COUNTER")).message).toBe(
      "No counter is assigned to your account. Ask your owner to assign one."
    );
    expect(toUserFacingError(new ApiError("Stock short", 409, "INSUFFICIENT_STOCK")).message).toBe(
      "There isn't enough stock for this bill. Check quantities and retry."
    );
  });

  it("maps network failures and timeouts without echoing browser error text", () => {
    const network = toUserFacingError(new TypeError("Failed to fetch"));
    expect(network).toMatchObject({
      category: "offline",
      title: "Connection problem",
      message: "Check your connection and try again.",
    });
    expect(network.retryable).toBe(true);

    const timeout = toUserFacingError(new DOMException("The operation was aborted", "AbortError"));
    expect(timeout).toMatchObject({
      category: "timeout",
      title: "Taking too long",
      message: "The server took too long. Try again.",
    });
  });

  it("uses the caller's fallback for plain errors and never leaks its message", () => {
    const result = toUserFacingError(new Error(SERVER_LEAK), "Failed to load orders");

    expect(result.category).toBe("unknown");
    expect(result.message).toBe("Failed to load orders");
    expect(JSON.stringify(result)).not.toContain("P2014");
  });

  it("handles non-error values", () => {
    expect(toUserFacingError(null).message).toBe("Something went wrong. Try again.");
    expect(toUserFacingError("boom").message).toBe("Something went wrong. Try again.");
  });

  it("lets callers override the generic fallback for unexpected failures", () => {
    expect(toUserFacingError(undefined, "Restock failed").message).toBe("Restock failed");
  });
});

describe("errorMessage", () => {
  it("returns only the safe message for inline error state", () => {
    expect(errorMessage(new ApiError(SERVER_LEAK, 500), "Save failed")).toBe("Something went wrong on our side. Try again.");
  });
});

describe("errorAlert", () => {
  it("provides a categorised title and body for the shared alert dialog", () => {
    expect(errorAlert(new ApiError(SERVER_LEAK, 503, "DB_NOT_CONFIGURED"))).toEqual({
      title: "Service unavailable",
      description: "The service is temporarily unavailable. Try again later.",
      danger: true,
    });
  });

  it("uses the caller's title only when the error has no known category", () => {
    expect(errorAlert(new Error(SERVER_LEAK), "Delete failed").title).toBe("Delete failed");
    expect(errorAlert(new ApiError(SERVER_LEAK, 500)).title).toBe("Something went wrong");
  });
});

describe("toastAlert", () => {
  it("carries the category so the toast can show the right cue", () => {
    expect(toastAlert(new ApiError("Database not configured. Set DATABASE_URL", 503, "DB_NOT_CONFIGURED"))).toEqual({
      title: "Service unavailable",
      description: "The service is temporarily unavailable. Try again later.",
      category: "unavailable",
    });
  });

  it("uses the caller's title for an unmapped failure", () => {
    expect(toastAlert(new Error(SERVER_LEAK), "Sync failed").title).toBe("Sync failed");
  });
});

describe("reportError", () => {
  it("logs the raw error only in development and returns the safe message", () => {
    vi.stubEnv("NODE_ENV", "development");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = reportError(new ApiError(SERVER_LEAK, 500), "inventory");

    expect(result.category).toBe("server");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(String(spy.mock.calls[0]?.join(" "))).toContain("P2014");
  });

  it("stays silent in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    reportError(new ApiError(SERVER_LEAK, 500));

    expect(spy).not.toHaveBeenCalled();
  });
});
