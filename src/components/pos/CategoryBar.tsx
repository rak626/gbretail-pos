"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Props = {
  categories: string[];
  value: string;
  onChange: (category: string) => void;
};

/**
 * Single-row category filter with edge fade + scroll buttons when the chips
 * overflow. The active chip is the only heading the product grid needs.
 */
export default function CategoryBar({ categories, value, onChange }: Props) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const updateEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setEdges({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    updateEdges();
    const el = scrollerRef.current;
    if (!el) return;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateEdges);
    observer?.observe(el);
    window.addEventListener("resize", updateEdges);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateEdges);
    };
  }, [updateEdges, categories]);

  const scroll = (direction: -1 | 1) => {
    scrollerRef.current?.scrollBy({ left: direction * 240, behavior: "smooth" });
  };

  return (
    <div className="relative">
      <div
        ref={scrollerRef}
        onScroll={updateEdges}
        className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {categories.map((category) => (
          <Button
            key={category}
            variant={value === category ? "default" : "outline"}
            size="sm"
            aria-pressed={value === category}
            onClick={() => onChange(category)}
            className={cn("h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold", value !== category && "bg-card")}
          >
            {category}
          </Button>
        ))}
      </div>

      {edges.left && (
        <>
          <div className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-card to-transparent" />
          <Button
            variant="outline"
            size="icon"
            aria-label="Scroll categories left"
            onClick={() => scroll(-1)}
            className="absolute left-0 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-card shadow-sm"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        </>
      )}
      {edges.right && (
        <>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-card to-transparent" />
          <Button
            variant="outline"
            size="icon"
            aria-label="Scroll categories right"
            onClick={() => scroll(1)}
            className="absolute right-0 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-card shadow-sm"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </>
      )}
    </div>
  );
}
