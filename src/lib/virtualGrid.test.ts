import { describe, expect, it } from "vitest";
import { getVisibleRange } from "./virtualGrid";

const base = {
  rowHeight: 100,
  gap: 10,
  viewportHeight: 300,
  overscan: 2,
};

describe("getVisibleRange", () => {
  it("returns an empty range when there are no rows", () => {
    expect(getVisibleRange({ ...base, scrollTop: 0, rowCount: 0 })).toEqual({
      startRow: 0,
      endRow: -1,
      offsetY: 0,
      totalHeight: 0,
    });
  });

  it("starts at the first row with overscan below the fold", () => {
    const range = getVisibleRange({ ...base, scrollTop: 0, rowCount: 20 });

    expect(range.startRow).toBe(0);
    // 3 visible rows (300 / 110) + 2 overscan rows below.
    expect(range.endRow).toBe(6);
    expect(range.offsetY).toBe(0);
    expect(range.totalHeight).toBe(20 * 110 - 10);
  });

  it("windows around the scroll position with overscan above and below", () => {
    const range = getVisibleRange({ ...base, scrollTop: 550, rowCount: 20 });

    // Row 5 is at the top of the viewport; 2 rows of overscan above it.
    expect(range.startRow).toBe(3);
    expect(range.endRow).toBe(9);
    expect(range.offsetY).toBe(330);
  });

  it("clamps to the last row near the bottom", () => {
    const range = getVisibleRange({ ...base, scrollTop: 2100, rowCount: 20 });

    expect(range.startRow).toBe(17);
    expect(range.endRow).toBe(19);
  });

  it("ignores negative scroll offsets", () => {
    const range = getVisibleRange({ ...base, scrollTop: -50, rowCount: 20 });

    expect(range.startRow).toBe(0);
  });
});
