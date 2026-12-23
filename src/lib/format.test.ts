import { describe, expect, it } from "vitest";
import { formatLooseQty } from "./format";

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
