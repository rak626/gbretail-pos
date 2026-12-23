"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ProductSearchBox from "./ProductSearchBox";
import CategoryBar from "./CategoryBar";
import ProductGrid from "./ProductGrid";
import { Button } from "@/components/ui/button";
import { useCartStore } from "@/store/cartStore";
import { selectCatalogCategories, useCatalogStore } from "@/store/catalogStore";
import type { CartItem, Product } from "@/types";

/**
 * `Product.id` comes from `toBillingProduct` and is a shop-product id. The cart
 * keeps it in `productId`; checkout maps it to the backend's `shopProductId`.
 */
function cartItemFromProduct(p: Product): CartItem {
  return {
    productId: p.id,
    name: p.name,
    price: p.price || p.rate_per_kg || 0,
    unit: "pcs",
    quantity: 1,
    lineTotal: p.price || p.rate_per_kg || 0,
    isCustom: false,
    is_loose: false,
    category: p.category,
    costPrice: p.costPrice ?? 0,
  };
}

type Props = {
  /** Legacy sessions can predate counter assignment; the POS stays blocked then. */
  counterBlocked?: boolean;
};

/**
 * Everything left of the bill rail: inline search on top, then the full
 * category-filtered catalog as a virtualized tile grid. Recents live only in
 * the search dropdown on empty focus, not duplicated as chips.
 */
export default function ProductWorkspace({ counterBlocked = false }: Props) {
  const catalog = useCatalogStore((s) => s.products);
  const loaded = useCatalogStore((s) => s.loaded);
  const loading = useCatalogStore((s) => s.loading);
  const error = useCatalogStore((s) => s.error);
  const loadCatalog = useCatalogStore((s) => s.loadCatalog);
  const productFreq = useCartStore((s) => s.productFreq);
  const addItem = useCartStore((s) => s.addItem);
  const openLooseModal = useCartStore((s) => s.openLooseModal);
  const [category, setCategory] = useState("All");

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const categories = useMemo(() => selectCatalogCategories(catalog), [catalog]);

  // Full filtered list, top sellers first. No 12-item cap: the grid virtualizes.
  const products = useMemo(() => {
    const filtered =
      category === "All"
        ? [...catalog]
        : category === "Loose Items"
          ? catalog.filter((p) => p.is_loose)
          : catalog.filter((p) => p.category === category);
    return filtered.sort((a, b) => (productFreq[b.id] ?? 0) - (productFreq[a.id] ?? 0));
  }, [catalog, category, productFreq]);

  const handleProductClick = useCallback(
    (p: Product) => {
      if (p.is_loose) {
        openLooseModal(p);
      } else {
        addItem(cartItemFromProduct(p));
      }
    },
    [addItem, openLooseModal]
  );

  const showSkeleton = loading && !loaded && catalog.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="shrink-0">
        <ProductSearchBox />
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border bg-card">
        <div className="shrink-0 p-3 pb-2">
          <CategoryBar categories={categories} value={category} onChange={setCategory} />
        </div>

        {error && products.length > 0 && (
          <div className="mx-3 mb-2 flex shrink-0 items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/15 px-3 py-1.5 text-xs text-warning-foreground">
            <span>Showing the cached catalog.</span>
            <button type="button" onClick={() => loadCatalog(true)} className="font-semibold underline">
              Retry
            </button>
          </div>
        )}

        <div className="min-h-0 flex-1">
          {counterBlocked ? (
            <div className="flex h-full items-center justify-center p-8">
              <div className="w-full max-w-sm rounded-2xl border bg-card p-6 text-center">
                <div className="font-semibold">No counter assigned</div>
              </div>
            </div>
          ) : showSkeleton ? (
            <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3 xl:grid-cols-4" aria-hidden>
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-28 animate-pulse rounded-2xl border bg-muted/40" />
              ))}
            </div>
          ) : error && products.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button variant="outline" size="sm" onClick={() => loadCatalog(true)}>
                Retry
              </Button>
            </div>
          ) : products.length === 0 ? (
            <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
              {loaded ? "No products in this category yet — add them from Inventory." : "Loading catalog…"}
            </div>
          ) : (
            // Remount per category: the scroll window resets to the top.
            <ProductGrid key={category} products={products} onAdd={handleProductClick} />
          )}
        </div>
      </div>
    </div>
  );
}
