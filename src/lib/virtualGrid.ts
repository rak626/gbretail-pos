export type VirtualRangeInput = {
  scrollTop: number;
  viewportHeight: number;
  rowHeight: number;
  gap: number;
  rowCount: number;
  overscan?: number;
};

export type VirtualRange = {
  /** First rendered row (inclusive). */
  startRow: number;
  /** Last rendered row (inclusive); -1 when there is nothing to render. */
  endRow: number;
  /** Pixel offset of the first rendered row inside the scroll content. */
  offsetY: number;
  /** Full scrollable height of all rows. */
  totalHeight: number;
};

/**
 * Fixed-row windowing math for the POS product grid.
 * Pure so the range logic is unit-testable without a browser layout.
 */
export function getVisibleRange({
  scrollTop,
  viewportHeight,
  rowHeight,
  gap,
  rowCount,
  overscan = 3,
}: VirtualRangeInput): VirtualRange {
  if (rowCount <= 0) return { startRow: 0, endRow: -1, offsetY: 0, totalHeight: 0 };

  const stride = rowHeight + gap;
  const top = Math.max(0, scrollTop);
  const startRow = Math.max(0, Math.floor(top / stride) - overscan);
  const visibleRows = Math.max(1, Math.ceil(viewportHeight / stride));
  const endRow = Math.min(rowCount - 1, startRow + visibleRows + overscan * 2 - 1);

  return {
    startRow,
    endRow,
    offsetY: startRow * stride,
    totalHeight: rowCount * stride - gap,
  };
}
