import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import GlobalErrorHandler from "./GlobalErrorHandler";
import { ToastViewport } from "./toast";

afterEach(cleanup);

describe("GlobalErrorHandler", () => {
  it("turns an uncaught error into a safe toast and suppresses the browser default", () => {
    render(<><ToastViewport /><GlobalErrorHandler /></>);
    const event = new ErrorEvent("error", {
      error: new Error("P2014: foreign key constraint failed on `orders.shopId`"),
      cancelable: true,
    });

    act(() => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(true);
    expect(screen.queryByText(/P2014|foreign key/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Something went wrong. Try again.");
  });

  it("turns an unhandled rejection into a safe toast", () => {
    render(<><ToastViewport /><GlobalErrorHandler /></>);
    const event = new Event("unhandledrejection", { cancelable: true });
    Object.defineProperty(event, "reason", { value: new Error("kaboom in a background job") });

    act(() => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(true);
    expect(screen.queryByText(/kaboom/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("ignores resource load errors that carry no exception", () => {
    render(<><ToastViewport /><GlobalErrorHandler /></>);
    const event = new Event("error", { cancelable: true });

    act(() => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(false);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
