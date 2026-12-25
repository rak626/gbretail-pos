"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import PosProductCard from "./PosProductCard";
import { getVisibleRange } from "@/lib/virtualGrid";
import type { Product } from "@/types";

const GAP = 12;
const ROW_HEIGHT = 136;
// 200px keeps three tiles per row at 1280px (720p) once the bill rail is docked.
const MIN_COLUMN_WIDTH = 200;

type Props = {
  products: Product[];
  onAdd: (p: Product) => void;
};

/**
 * Windowed product tiles: only the visible rows (plus overscan) are mounted,
 * so a 10k-SKU catalog scrolls without a DOM blow-up. Quick keys 1–9 map to
 * the first nine visible tiles and only fire when no field or dialog owns
 * the keyboard.
 */
export default function ProductGrid({ products, onAdd }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef(0);
  const visibleRef = useRef<Product[]>([]);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [scrollTop, setScrollTop] = useState(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setViewport({ width: el.clientWidth, height: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const handleScroll = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      setScrollTop(scrollRef.current?.scrollTop ?? 0);
    });
  }, []);

  const width = viewport.width || 640;
  const height = viewport.height || 480;
  const columns = Math.max(1, Math.floor((width + GAP) / (MIN_COLUMN_WIDTH + GAP)));
  const rowCount = Math.ceil(products.length / columns);
  const range = getVisibleRange({
    scrollTop,
    viewportHeight: height,
    rowHeight: ROW_HEIGHT,
    gap: GAP,
    rowCount,
  });

  const visible = products.slice(range.startRow * columns, (range.endRow + 1) * columns);
  visibleRef.current = visible;

  const renderedRows = range.endRow - range.startRow + 1;
  const renderedHeight = renderedRows > 0 ? renderedRows * (ROW_HEIGHT + GAP) - GAP : 0;
  const bottomSpacer = Math.max(0, range.totalHeight - range.offsetY - renderedHeight);

  // Quick keys 1–9 → first nine visible tiles. Ignore while typing in a field
  // or while a dialog/menu owns the keyboard.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!/^[1-9]$/.test(e.key)) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      const product = visibleRef.current[Number(e.key) - 1];
      if (!product) return;
      e.preventDefault();
      onAdd(product);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onAdd]);

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="h-full overflow-y-auto overscroll-contain px-3 pb-3"
      data-testid="product-grid"
      data-total={products.length}
      data-visible={visible.length}
      data-columns={columns}
    >
      <div
        className="grid"
        style={{
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gridAutoRows: ROW_HEIGHT,
          gap: GAP,
          paddingTop: range.offsetY,
        }}
      >
        {visible.map((product, index) => (
          <PosProductCard
            key={product.id}
            product={product}
            onAdd={onAdd}
            quickKey={index < 9 ? index + 1 : undefined}
          />
        ))}
      </div>
      {bottomSpacer > 0 && <div aria-hidden style={{ height: bottomSpacer }} />}
    </div>
  );
}
