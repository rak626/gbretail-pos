import { describe, expect, it } from "vitest";
import { formatLooseQty, formatPriceCompact } from "./format";

describe("formatLooseQty", () => {
  it("prints whole kilograms without decimals", () => {
    expect(formatLooseQty(1)).toBe("1 kg");
    expect(formatLooseQty(2)).toBe("2 kg");
  });

  it("trims trailing zeros up to 3 decimals", () => {
    expect(formatLooseQty(1.25)).toBe("1.25 kg");
    expect(formatLooseQty(1.456)).toBe("1.456 kg");
    expect(formatLooseQty(1.2504)).toBe("1.25 kg");
  });

  it("shows grams below 1 kg", () => {
    expect(formatLooseQty(0.5)).toBe("500 g");
    expect(formatLooseQty(0.25)).toBe("250 g");
    expect(formatLooseQty(0.075)).toBe("75 g");
  });

  it("rounds sub-kg weights that reach 1000 g up to 1 kg", () => {
    expect(formatLooseQty(0.9996)).toBe("1 kg");
  });

  it("handles empty weights", () => {
    expect(formatLooseQty()).toBe("0 g");
    expect(formatLooseQty(0)).toBe("0 g");
    expect(formatLooseQty(-1)).toBe("0 g");
  });
});

describe("formatPriceCompact", () => {
  it("drops decimals for whole rupees", () => {
    expect(formatPriceCompact(260)).toBe("₹260");
    expect(formatPriceCompact(1200)).toBe("₹1,200");
  });

  it("keeps paise", () => {
    expect(formatPriceCompact(485.36)).toBe("₹485.36");
    expect(formatPriceCompact("120.5")).toBe("₹120.50");
  });

  it("coerces empty values to zero", () => {
    expect(formatPriceCompact(null)).toBe("₹0");
    expect(formatPriceCompact(undefined)).toBe("₹0");
  });
});
