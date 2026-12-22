// Tender derivation shared by every print entry point (payment sheet, order
// reprints, customer history). Keeps the receipt's Payment Details section
// consistent with the order's stored payment method.

import type { ReceiptPayment } from "./types";
import { round2 } from "./tax";

export type PaymentSource = {
  paymentMethod?: string | null;
  cashAmount?: number | null;
  upiAmount?: number | null;
  /** Cash actually handed over at the counter (≥ total). Informational only — the payable stays `total`. */
  cashReceived?: number | null;
  total: number;
  upiId?: string | null;
  customerName?: string | null;
};

/** Normalises an order/payment-method pair into printed tender rows. */
export function derivePayments(src: PaymentSource): ReceiptPayment[] {
  const total = Number(src.total) || 0;
  const method = (src.paymentMethod ?? "").toLowerCase();

  if (method === "split") {
    const rows: ReceiptPayment[] = [];
    const cash = Number(src.cashAmount) || 0;
    const upi = Number(src.upiAmount) || 0;
    if (cash > 0) rows.push({ type: "CASH", reference: "-", amount: cash });
    if (upi > 0) rows.push({ type: "UPI", reference: src.upiId || "-", amount: upi });
    if (rows.length === 0) rows.push({ type: "SPLIT", reference: "-", amount: total });
    return rows;
  }
  if (method === "upi") {
    return [{ type: "UPI", reference: src.upiId || "-", amount: total }];
  }
  if (method === "khata" || method === "credit") {
    return [{ type: "KHATA", reference: src.customerName || "-", amount: total }];
  }
  if (method === "card") {
    return [{ type: "CARD", reference: "-", amount: total }];
  }
  if (method === "cash") {
    const received = round2(Number(src.cashReceived) || 0);
    if (received > total) {
      // Tendered amount on the CASH row; CHANGE is returned to the customer
      // (the receipt totaliser excludes it from the received sum).
      return [
        { type: "CASH", reference: "-", amount: received },
        { type: "CHANGE", reference: "-", amount: round2(received - total) },
      ];
    }
    return [{ type: "CASH", reference: "-", amount: total }];
  }
  if (method) {
    return [{ type: method.toUpperCase(), reference: "-", amount: total }];
  }
  return [{ type: "PAYABLE", reference: "-", amount: total }];
}
