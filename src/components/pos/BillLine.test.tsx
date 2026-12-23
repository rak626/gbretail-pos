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

const noop = () => {};

describe("BillLine", () => {
  it("increments quantity", () => {
    const onUpdateQty = vi.fn();
    render(<BillLine item={line()} index={3} onUpdateQty={onUpdateQty} onLooseEdit={noop} onRemove={noop} />);

    fireEvent.click(screen.getByLabelText("Increase quantity"));

    expect(onUpdateQty).toHaveBeenCalledWith(3, 3);
  });

  it("removes the line when decrementing the last unit", () => {
    const onUpdateQty = vi.fn();
    const onRemove = vi.fn();
    render(
      <BillLine
        item={line({ quantity: 1, lineTotal: 40 })}
        index={0}
        onUpdateQty={onUpdateQty}
        onLooseEdit={noop}
        onRemove={onRemove}
      />
    );

    fireEvent.click(screen.getByLabelText("Decrease quantity"));

    expect(onRemove).toHaveBeenCalledWith(0);
    expect(onUpdateQty).not.toHaveBeenCalled();
  });

  it("opens loose weight editing from the stepper", () => {
    const onLooseEdit = vi.fn();
    render(
      <BillLine
        item={line({ is_loose: true, quantity: 0, weight: 0.5, lineTotal: 20 })}
        index={1}
        onUpdateQty={noop}
        onLooseEdit={onLooseEdit}
        onRemove={noop}
      />
    );

    fireEvent.click(screen.getAllByLabelText("Edit loose weight")[0]!);

    expect(onLooseEdit).toHaveBeenCalledWith(1);
  });

  it("commits a typed quantity", () => {
    const onUpdateQty = vi.fn();
    render(<BillLine item={line()} index={0} onUpdateQty={onUpdateQty} onLooseEdit={noop} onRemove={noop} />);

    fireEvent.click(screen.getByTitle("Tap to type quantity"));
    const input = screen.getByLabelText("Quantity");
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onUpdateQty).toHaveBeenCalledWith(0, 5);
  });
});
