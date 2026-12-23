import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CashPanel } from "./CashPanel";

afterEach(cleanup);

function renderPanel(grandTotal = 100) {
  const onPay = vi.fn();
  render(<CashPanel grandTotal={grandTotal} offline={false} saving={false} registerConfirm={vi.fn()} onPay={onPay} />);
  return { onPay, input: screen.getByLabelText(/cash received/i) };
}

describe("CashPanel", () => {
  it("defaults to the exact total and pays it", () => {
    const { onPay, input } = renderPanel();
    expect(input).toHaveValue(100);

    fireEvent.click(screen.getByRole("button", { name: /complete cash payment/i }));
    expect(onPay).toHaveBeenCalledWith(100);
  });

  it("blocks confirm when cash received is short", () => {
    const { onPay, input } = renderPanel();

    fireEvent.change(input, { target: { value: "50" } });
    const button = screen.getByRole("button", { name: /complete cash payment/i });
    expect(button).toBeDisabled();

    fireEvent.click(button);
    expect(onPay).not.toHaveBeenCalled();
  });

  it("submits the tendered amount with change above the total", () => {
    const { onPay, input } = renderPanel();

    fireEvent.change(input, { target: { value: "150" } });
    fireEvent.submit(input.closest("form")!);

    expect(onPay).toHaveBeenCalledWith(150);
  });
});
