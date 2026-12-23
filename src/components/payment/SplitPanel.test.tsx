import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SplitPanel } from "./SplitPanel";

afterEach(cleanup);

function renderPanel(grandTotal = 100) {
  const onPay = vi.fn();
  render(<SplitPanel grandTotal={grandTotal} offline={false} saving={false} registerConfirm={vi.fn()} onPay={onPay} />);
  return { onPay, cash: screen.getByLabelText(/^cash$/i), upi: screen.getByLabelText(/^upi$/i) };
}

describe("SplitPanel", () => {
  it("auto-fills the other half and pays when the sum matches", () => {
    const { onPay, cash, upi } = renderPanel();

    fireEvent.change(cash, { target: { value: "60" } });
    expect(upi).toHaveValue(40);

    fireEvent.click(screen.getByRole("button", { name: /pay split bill/i }));
    expect(onPay).toHaveBeenCalledWith(60, 40);
  });

  it("blocks confirm when the split does not add up", () => {
    const { onPay, cash } = renderPanel();

    fireEvent.change(cash, { target: { value: "150" } });
    const button = screen.getByRole("button", { name: /pay split bill/i });
    expect(button).toBeDisabled();

    fireEvent.click(button);
    expect(onPay).not.toHaveBeenCalled();
  });
});
