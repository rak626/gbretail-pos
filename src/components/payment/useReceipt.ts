"use client";

import { useCallback } from "react";
import { useCartStore } from "@/store/cartStore";
import { generateReceiptHTML, printReceiptHTML, type ReceiptPayment } from "@/lib/print";
import { useReceiptShop } from "@/hooks/useReceiptShop";
import { useReceiptMeta } from "@/hooks/useReceiptMeta";
import type { ReceiptItem } from "@/types";

type PrintReceiptOptions = {
  orderNumber?: string;
  custName?: string;
  phone?: string | null;
  payments?: ReceiptPayment[];
};

/**
 * Builds receipt rows from the live bill and prints them.
 * A missing order number prints a DRAFT-watermarked slip, never a fake bill number.
 */
export function useReceipt() {
  const items = useCartStore((s) => s.items);
  const discount = useCartStore((s) => s.discount);
  const currentCustomer = useCartStore((s) => s.currentCustomer);
  const grandTotal = useCartStore((s) => s.calculateGrandTotal());
  const receiptShop = useReceiptShop();
  const receiptMeta = useReceiptMeta();

  const buildReceiptItems = useCallback(
    (): ReceiptItem[] =>
      items.map((item) => ({
        name: item.name,
        qty: item.isCustom ? String(item.unit) : item.is_loose || item.weight ? `${item.weight ?? 0}` : `${item.quantity ?? 1}`,
        quantity: item.quantity ?? null,
        weight: item.weight ?? null,
        price: item.price,
        perUnit: item.isCustom ? item.unit : item.is_loose || item.weight ? "kg" : item.unit || "pcs",
        unit: item.unit,
        isCustom: item.isCustom,
        lineTotal: item.lineTotal,
        articleCode: item.productId ? String(item.productId).slice(-10) : undefined,
      })),
    [items]
  );

  const printReceipt = useCallback(
    ({ orderNumber, custName, phone, payments }: PrintReceiptOptions = {}) => {
      const billNo = orderNumber ?? "DRAFT — NOT SAVED";
      const html = generateReceiptHTML(
        buildReceiptItems(),
        grandTotal,
        discount,
        custName ?? currentCustomer?.name,
        billNo,
        receiptShop,
        {
          ...receiptMeta,
          billNo,
          billDate: new Date(),
          payments,
          customerPhone: phone ?? currentCustomer?.phone ?? null,
        }
      );
      if (!printReceiptHTML(html)) {
        // Popup blocked and iframe failed — surface via console (kiosk safe).
        console.warn("[print] popup blocked — allow popups or use browser print");
      }
    },
    [buildReceiptItems, grandTotal, discount, currentCustomer, receiptShop, receiptMeta]
  );

  return { buildReceiptItems, printReceipt };
}
