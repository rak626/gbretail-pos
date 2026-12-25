import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { UpiPanel } from "./UpiPanel";

afterEach(cleanup);

function renderPanel(overrides: Partial<Parameters<typeof UpiPanel>[0]> = {}) {
  const onPay = vi.fn();
  render(
    <UpiPanel
      grandTotal={250}
      upiId="shop@upi"
      payeeName="GB Retail"
      offline={false}
      saving={false}
      registerConfirm={vi.fn()}
      onPay={onPay}
      {...overrides}
    />
  );
  return { onPay };
}

describe("UpiPanel", () => {
  it("shows a QR but saves nothing until Payment received is clicked", () => {
    const { onPay } = renderPanel();

    expect(screen.getByRole("img", { name: /UPI QR to pay/i })).toBeInTheDocument();
    expect(onPay).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /payment received/i }));
    expect(onPay).toHaveBeenCalledTimes(1);
  });

  it("hides the QR and explains when no UPI ID is configured", () => {
    renderPanel({ upiId: null });

    expect(screen.queryByRole("img", { name: /UPI QR to pay/i })).not.toBeInTheDocument();
    expect(screen.getByText(/No UPI ID configured/i)).toBeInTheDocument();
  });

  it("does not save while a payment is already in flight", () => {
    const { onPay } = renderPanel({ saving: true });

    fireEvent.click(screen.getByRole("button", { name: /saving/i }));
    expect(onPay).not.toHaveBeenCalled();
  });
});
