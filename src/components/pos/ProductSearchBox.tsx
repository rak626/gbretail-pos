"use client";

import { useCallback } from "react";
import SearchBox, { SEARCH_MIN_CHARS } from "@/components/SearchBox";
import { useProductSearch } from "@/hooks/useProductSearch";
import { Badge } from "@/components/ui/badge";
import { Kbd } from "@/components/ui/kbd";
import { formatINR } from "@/lib/utils";
import { isLowStock, isOutOfStock } from "@/lib/stock";
import { ScanBarcode } from "lucide-react";

const LISTBOX_ID = "pos-hero-listbox";
const optionId = (idx: number) => `pos-hero-opt-${idx}`;

/**
 * Inline billing search (top-left of the billing screen): hero input with
 * results dropdown attached below. useProductSearch provides instant local +
 * debounced API search, exact-barcode fast path, arrow navigation and
 * Enter-to-add. F2 focuses this box; focusing it empty shows recent items.
 */
export default function ProductSearchBox() {
  const refocus = useCallback(() => {
    setTimeout(() => window.dispatchEvent(new CustomEvent("focus-search")), 60);
  }, []);

  const {
    searchQuery,
    results,
    show,
    setShow,
    activeIndex,
    setActiveIndex,
    searching,
    listRef,
    add,
    handleImmediate,
    handleDebouncedSearch,
    handleClear,
    handleFocusSearch,
    showSuggestions,
    handleKeyDown,
  } = useProductSearch({ onAdd: refocus });

  const hasQuery = searchQuery.trim().length >= SEARCH_MIN_CHARS;
  const showDropdown = show && (results.length > 0 || searching || hasQuery);
  // Recents on empty focus are a light suggestion list, not a modal moment.
  const showScrim = showDropdown && hasQuery;

  return (
    <div
      className="relative z-40"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setShow(false);
      }}
    >
      {showScrim && (
        <div
          aria-hidden
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShow(false)}
          className="fixed inset-0 z-0 bg-foreground/10 dark:bg-black/40 supports-backdrop-filter:backdrop-blur-[2px] animate-in fade-in-0 duration-150"
        />
      )}

      <div className="relative z-10">
        <SearchBox
          variant="card"
          size="hero"
          elevated={showDropdown}
          placeholder="Scan barcode or type product name..."
          leftIcon={<ScanBarcode className="h-4 w-4" aria-hidden />}
          value={searchQuery}
          onValueChange={handleImmediate}
          onSearch={handleDebouncedSearch}
          onClear={handleClear}
          onFocusSearch={handleFocusSearch}
          onEmptyFocus={showSuggestions}
          onKeyDown={handleKeyDown}
          loading={searching}
          combobox={{
            expanded: showDropdown,
            controlsId: LISTBOX_ID,
            activeId: activeIndex >= 0 && activeIndex < results.length ? optionId(activeIndex) : undefined,
          }}
        />
      </div>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1.5 overflow-hidden rounded-2xl border bg-popover shadow-2xl animate-in fade-in-0 slide-in-from-top-2 duration-150">
          <div
            ref={listRef}
            id={LISTBOX_ID}
            role="listbox"
            aria-label="Product suggestions"
            className="max-h-[min(45dvh,420px)] overflow-y-auto p-2"
          >
            {searching && results.length === 0 ? (
              <div className="space-y-1" role="status" aria-label="Searching products">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex min-h-14 items-center justify-between gap-3 rounded-xl px-3 py-2.5">
                    <div className="h-4 w-2/5 animate-pulse rounded bg-muted" />
                    <div className="h-4 w-16 animate-pulse rounded bg-muted" />
                  </div>
                ))}
              </div>
            ) : results.length > 0 ? (
              <>
                {!hasQuery && (
                  <div
                    role="presentation"
                    className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    Recent
                  </div>
                )}
                {results.map((p, idx) => {
                  const active = activeIndex === idx;
                  return (
                    <div
                      key={p.id}
                      id={optionId(idx)}
                      role="option"
                      aria-selected={active}
                      data-index={idx}
                      onMouseMove={() => setActiveIndex(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        add(p);
                      }}
                      className={`relative flex min-h-14 cursor-default select-none items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm outline-hidden ${
                        active
                          ? "bg-muted text-foreground before:absolute before:inset-y-2.5 before:left-0.5 before:w-[3px] before:rounded-full before:bg-primary"
                          : ""
                      }`}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="truncate text-[15px] font-semibold">{p.name}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{p.category}</span>
                        {isOutOfStock(p) && (
                          <Badge variant="destructive" className="shrink-0 text-xs">
                            Out{p.stockQuantity != null ? ` • ${p.stockQuantity}` : ""}
                          </Badge>
                        )}
                        {!isOutOfStock(p) && isLowStock(p) && (
                          <Badge className="shrink-0 border-amber-200 bg-amber-100 text-xs text-amber-800">
                            Low • {p.stockQuantity}
                          </Badge>
                        )}
                      </span>
                      <span className="ml-2 shrink-0 text-[16px] font-extrabold tabular-nums text-primary">
                        {p.is_loose ? `${formatINR(p.rate_per_kg || 0)}/kg` : formatINR(p.price || 0)}
                      </span>
                    </div>
                  );
                })}
              </>
            ) : (
              <div className="py-8 text-center text-sm text-muted-foreground">
                <div>No products found for &ldquo;{searchQuery.trim()}&rdquo;</div>
                <div className="mt-1 text-xs">Check the spelling or scan the barcode</div>
              </div>
            )}
          </div>
          {results.length > 0 && (
            <div className="flex items-center justify-between border-t px-3 py-2 text-[11px] text-muted-foreground">
              <span className="tabular-nums">
                {hasQuery
                  ? `${results.length} ${results.length === 1 ? "result" : "results"}`
                  : "Recent items"}
              </span>
              <span className="hidden items-center gap-3 sm:flex">
                <span className="flex items-center gap-1">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd> navigate
                </span>
                <span className="flex items-center gap-1">
                  <Kbd>Enter</Kbd> add
                </span>
                <span className="flex items-center gap-1">
                  <Kbd>Esc</Kbd> close
                </span>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
