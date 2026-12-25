import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import { useKeyboardShortcuts } from "./useKeyboardShortcuts";
import { useCartStore } from "@/store/cartStore";

function Harness() {
  useKeyboardShortcuts();
  return (
    <div>
      <div data-bill-line>
        <button type="button" data-bill-value>
          Qty first
        </button>
      </div>
      <div data-bill-line data-active="true">
        <button type="button" data-bill-value>
          Qty active
        </button>
      </div>
    </div>
  );
}

afterEach(() => {
  cleanup();
  useCartStore.setState({ paymentModalOpen: false });
});

describe("useKeyboardShortcuts bill-line jump", () => {
  it("claims F6 (preventDefault) and focuses the active line's value", () => {
    render(<Harness />);

    const evt = new KeyboardEvent("keydown", { key: "F6", bubbles: true, cancelable: true });
    window.dispatchEvent(evt);

    expect(evt.defaultPrevented).toBe(true);
    expect(document.activeElement).toHaveTextContent("Qty active");
  });

  it("Alt+B focuses the active line's value", () => {
    render(<Harness />);

    const evt = new KeyboardEvent("keydown", { key: "b", code: "KeyB", altKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(evt);

    expect(evt.defaultPrevented).toBe(true);
    expect(document.activeElement).toHaveTextContent("Qty active");
  });

  it("F6 is claimed but does not move focus while the payment modal is open", () => {
    useCartStore.setState({ paymentModalOpen: true });
    render(<Harness />);

    const evt = new KeyboardEvent("keydown", { key: "F6", bubbles: true, cancelable: true });
    window.dispatchEvent(evt);

    expect(evt.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });
});
