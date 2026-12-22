"use client";

import { useCallback } from "react";
import SearchBox, { SEARCH_MIN_CHARS } from "@/components/SearchBox";
import { useProductSearch } from "@/hooks/useProductSearch";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { formatINR } from "@/lib/utils";
import { isLowStock, isOutOfStock } from "@/lib/stock";
import { Loader2, ScanBarcode } from "lucide-react";

const LISTBOX_ID = "pos-hero-listbox";
const optionId = (idx: number) => `pos-hero-opt-${idx}`;

/**
 * Inline billing search (top-left of the billing screen): hero input with
 * results dropdown attached below. Shares useProductSearch with the F2
 * palette — same instant local + debounced API search, exact-barcode fast
 * path, arrow navigation and Enter-to-add. The palette still opens on F2.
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
    handleKeyDown,
  } = useProductSearch({ onAdd: refocus });

  const hasQuery = searchQuery.trim().length >= SEARCH_MIN_CHARS;
  const showDropdown = show && (results.length > 0 || searching || hasQuery);

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setShow(false);
      }}
    >
      <SearchBox
        variant="card"
        size="hero"
        placeholder="Scan barcode or type product name..."
        leftIcon={<ScanBarcode className="h-4 w-4" aria-hidden />}
        value={searchQuery}
        onValueChange={handleImmediate}
        onSearch={handleDebouncedSearch}
        onClear={handleClear}
        onFocusSearch={handleFocusSearch}
        onKeyDown={handleKeyDown}
        loading={searching}
        combobox={{
          expanded: showDropdown,
          controlsId: LISTBOX_ID,
          activeId: activeIndex >= 0 && activeIndex < results.length ? optionId(activeIndex) : undefined,
        }}
      />

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border bg-popover shadow-xl">
          <Command shouldFilter={false} className="bg-transparent">
            <CommandList ref={listRef} id={LISTBOX_ID} role="listbox" aria-label="Product suggestions" className="max-h-[40vh]">
              {searching && results.length === 0 ? (
                <div className="py-6 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Searching…
                </div>
              ) : results.length > 0 ? (
                <CommandGroup className="p-2">
                  {results.map((p, idx) => (
                    <CommandItem
                      key={p.id}
                      value={p.name}
                      data-index={idx}
                      onMouseMove={() => setActiveIndex(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        add(p);
                      }}
                      data-selected={activeIndex === idx ? "true" : undefined}
                      aria-selected={activeIndex === idx}
                      className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 aria-selected:bg-accent ${activeIndex === idx ? "bg-accent text-accent-foreground" : ""}`}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="truncate text-[15px] font-semibold">{p.name}</span>
                        <Badge variant="secondary" className="shrink-0 text-xs">
                          {p.category}
                        </Badge>
                        {p.stockQuantity != null && !isOutOfStock(p) && !isLowStock(p) && (
                          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{p.stockQuantity} left</span>
                        )}
                        {isOutOfStock(p) && (
                          <Badge variant="destructive" className="shrink-0 text-xs">
                            Out{p.stockQuantity != null ? ` • ${p.stockQuantity}` : ""}
                          </Badge>
                        )}
                        {!isOutOfStock(p) && isLowStock(p) && (
                          <Badge className="shrink-0 border-amber-200 bg-amber-100 text-xs text-amber-800">Low • {p.stockQuantity}</Badge>
                        )}
                      </span>
                      <span className="ml-2 shrink-0 text-[16px] font-extrabold tabular-nums text-primary">
                        {p.is_loose ? `${formatINR(p.rate_per_kg || 0)}/kg` : formatINR(p.price || 0)}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : (
                <CommandEmpty className="py-6 text-center text-sm text-muted-foreground">
                  No products found for &ldquo;{searchQuery.trim()}&rdquo;
                </CommandEmpty>
              )}
            </CommandList>
          </Command>
        </div>
      )}
    </div>
  );
}
