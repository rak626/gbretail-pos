import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BillLine } from "./BillLine";
import type { CartItem } from "@/types";

afterEach(cleanup);

function line(overrides: Partial<CartItem> = {}): CartItem {
  return {
    productId: "p1",
    name: "Sugar 1kg",
    price: 40,
    unit: "pcs",
    quantity: 2,
    lineTotal: 80,
    isCustom: false,
    ...overrides,
  };
}

type Handlers = {
  onUpdateQty: ReturnType<typeof vi.fn>;
  onUpdateWeight: ReturnType<typeof vi.fn>;
  onLooseEdit: ReturnType<typeof vi.fn>;
  onRemove: ReturnType<typeof vi.fn>;
};

function renderLine(overrides: Partial<CartItem> = {}, index = 0, active = false): Handlers {
  const handlers: Handlers = {
    onUpdateQty: vi.fn(),
    onUpdateWeight: vi.fn(),
    onLooseEdit: vi.fn(),
    onRemove: vi.fn(),
  };
  render(<BillLine item={line(overrides)} index={index} active={active} {...handlers} />);
  return handlers;
}

describe("BillLine", () => {
  it("increments quantity", () => {
    const h = renderLine();

    fireEvent.click(screen.getByLabelText("Increase Sugar 1kg"));

    expect(h.onUpdateQty).toHaveBeenCalledWith(0, 3);
  });

  it("removes the line when decrementing the last unit", () => {
    const h = renderLine({ quantity: 1, lineTotal: 40 });

    fireEvent.click(screen.getByLabelText("Decrease Sugar 1kg"));

    expect(h.onRemove).toHaveBeenCalledWith(0);
    expect(h.onUpdateQty).not.toHaveBeenCalled();
  });

  it("steps loose weight with the same stepper geometry", () => {
    const h = renderLine({ name: "Loose Moong Dal", is_loose: true, quantity: 0, weight: 0.5, price: 120, lineTotal: 60 }, 1);

    fireEvent.click(screen.getByLabelText("Increase Loose Moong Dal"));
    fireEvent.click(screen.getByLabelText("Decrease Loose Moong Dal"));

    expect(h.onUpdateWeight).toHaveBeenNthCalledWith(1, 1, 0.6);
    expect(h.onUpdateWeight).toHaveBeenNthCalledWith(2, 1, 0.4);
  });

  it("opens the weight editor at the minimum weight instead of removing", () => {
    const h = renderLine({ is_loose: true, quantity: 0, weight: 0.1, lineTotal: 12 });

    fireEvent.click(screen.getByLabelText("Decrease Sugar 1kg"));

    expect(h.onLooseEdit).toHaveBeenCalledWith(0);
    expect(h.onRemove).not.toHaveBeenCalled();
  });

  it("opens the weight editor from the value button", () => {
    const h = renderLine({ is_loose: true, quantity: 0, weight: 0.5, lineTotal: 60 }, 2);

    fireEvent.click(screen.getByLabelText("Edit weight of Sugar 1kg"));

    expect(h.onLooseEdit).toHaveBeenCalledWith(2);
  });

  it("commits a typed quantity", () => {
    const h = renderLine();

    fireEvent.click(screen.getByLabelText("Edit quantity of Sugar 1kg"));
    const input = screen.getByLabelText("Quantity of Sugar 1kg");
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(h.onUpdateQty).toHaveBeenCalledWith(0, 5);
  });

  it("adjusts the focused line with + and - keys", () => {
    const h = renderLine();

    fireEvent.keyDown(screen.getByLabelText("Increase Sugar 1kg"), { key: "=" });
    fireEvent.keyDown(screen.getByLabelText("Increase Sugar 1kg"), { key: "-" });

    expect(h.onUpdateQty).toHaveBeenNthCalledWith(1, 0, 3);
    expect(h.onUpdateQty).toHaveBeenNthCalledWith(2, 0, 1);
  });

  it("moves between line controls with arrow keys", () => {
    renderLine();

    const minus = screen.getByLabelText("Decrease Sugar 1kg");
    minus.focus();
    fireEvent.keyDown(minus, { key: "ArrowRight" });

    expect(screen.getByLabelText("Edit quantity of Sugar 1kg")).toHaveFocus();
  });

  it("puts only the active line's value button in the tab order", () => {
    renderLine({}, 0, true);

    expect(screen.getByLabelText("Edit quantity of Sugar 1kg")).toHaveAttribute("tabindex", "0");
    expect(screen.getByLabelText("Increase Sugar 1kg")).toHaveAttribute("tabindex", "-1");
    expect(screen.getByLabelText("Decrease Sugar 1kg")).toHaveAttribute("tabindex", "-1");
    expect(screen.getByLabelText("Remove Sugar 1kg")).toHaveAttribute("tabindex", "-1");
    expect(document.querySelector("[data-bill-line]")).toHaveAttribute("data-active", "true");
  });

  it("keeps the value button out of the tab order when not active", () => {
    renderLine();

    expect(screen.getByLabelText("Edit quantity of Sugar 1kg")).toHaveAttribute("tabindex", "-1");
    expect(document.querySelector("[data-bill-line]")).not.toHaveAttribute("data-active");
  });

  it("starts qty edit seeded with a typed digit", () => {
    const h = renderLine();
    const value = screen.getByLabelText("Edit quantity of Sugar 1kg");

    fireEvent.keyDown(value, { key: "5" });

    const input = screen.getByLabelText("Quantity of Sugar 1kg");
    expect(input).toHaveValue("5");
    fireEvent.change(input, { target: { value: "50" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(h.onUpdateQty).toHaveBeenCalledWith(0, 50);
  });

  it("ignores digit keys on a loose line's value button", () => {
    const h = renderLine({ is_loose: true, quantity: 0, weight: 0.5, lineTotal: 60 });

    fireEvent.keyDown(screen.getByLabelText("Edit weight of Sugar 1kg"), { key: "5" });

    expect(screen.queryByLabelText("Quantity of Sugar 1kg")).not.toBeInTheDocument();
    expect(h.onLooseEdit).not.toHaveBeenCalled();
  });

  it("has a trash button and explains a non-obvious total", () => {
    const h = renderLine();

    fireEvent.click(screen.getByLabelText("Remove Sugar 1kg"));
    expect(h.onRemove).toHaveBeenCalledWith(0);
    expect(screen.getByText("₹40.00 × 2")).toBeInTheDocument();
  });
});
