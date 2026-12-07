"use client";

import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  fetchShopProductsPaged,
  fetchShopProductsMeta,
  fetchShopProducts,
  fetchMasterProducts,
  enableShopProduct,
  updateShopProduct,
  deleteShopProduct,
  adjustStock,
  createShopProductBatch,
  fetchShopProductBatches,
  createMasterProductsBatch,
} from "@/lib/api";
import type { MasterProduct, Product, ShopProduct, ShopProductBatch, ShopProductView } from "@/types";
import { fetchMe } from "@/lib/authApi";
import { useConfirm } from "@/components/confirm-dialog";
import { errorMessage, toUserFacingError, toastAlert, errorAlert, type UserFacingError } from "@/lib/userFacingError";
import { showToast } from "@/components/toast";
import { ErrorMessage } from "@/components/ui/error-message";
import { useOfflineBlock } from "@/hooks/useOfflineBlock";
import { useAuthStore } from "@/store/authStore";
import { downloadCsv } from "@/lib/inventoryCsv";
import InventoryStats from "@/components/inventory/InventoryStats";
import InventoryToolbar from "@/components/inventory/InventoryToolbar";
import ProductTable from "@/components/inventory/ProductTable";
import AddProductsTable from "@/components/inventory/AddProductsTable";
import ProductDialog from "@/components/inventory/ProductDialog";
import RestockDialog from "@/components/inventory/RestockDialog";
import ImportDialog from "@/components/inventory/ImportDialog";
import { inventoryCapabilities, type Role } from "@/lib/inventoryPermissions";
import { emptyShopProductForm, type InventoryTab, type ProductSortBy, type ShopProductForm } from "@/components/inventory/types";
import { nearestBatchExpiry } from "@/lib/stock";
import { Package, Shield, ChevronLeft, ChevronRight, AlertTriangle } from "lucide-react";

const SEARCH_MIN = 2;
const PAGE_LIMIT = 50;

type ProductTarget =
  | { kind: "enable"; master: MasterProduct }
  | { kind: "edit"; shopProduct: ShopProduct }
  | null;

/** Billing-shaped projection for the restock dialog; no casts at the boundary. */
function restockProduct(sp: ShopProduct | null): Product | null {
  if (!sp) return null;
  return {
    id: sp.id,
    name: sp.masterProduct.name,
    category: sp.masterProduct.category,
    is_loose: sp.masterProduct.is_loose,
    unit: sp.masterProduct.unit,
    price: sp.shopPrice ?? sp.masterProduct.basePrice,
    costPrice: sp.costPrice,
    stockQuantity: sp.stockQuantity,
    lowStockThreshold: sp.lowStockThreshold,
  };
}

export default function InventoryPage() {
  const [tab, setTab] = useState<InventoryTab>("catalog");
  const [shopProducts, setShopProducts] = useState<ShopProduct[]>([]);
  const [masterProducts, setMasterProducts] = useState<MasterProduct[]>([]);
  const [enabledMasterIds, setEnabledMasterIds] = useState<Set<string>>(new Set());
  const [allBatches, setAllBatches] = useState<ShopProductBatch[]>([]);
  const [meta, setMeta] = useState<{ total: number; low: number; out: number; categories: string[] }>({ total: 0, low: 0, out: 0, categories: [] });
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sortBy, setSortBy] = useState<ProductSortBy>("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<UserFacingError | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const actor = useAuthStore((s) => s.user);
  const role = (actor?.role ?? "") as Role;
  const capabilities = inventoryCapabilities(role, Boolean(actor?.canManageInventory));
  const { confirm, notify } = useConfirm();
  const { offline, block, reason } = useOfflineBlock(notify);
  const [grantChecked, setGrantChecked] = useState(role !== "STAFF");

  // product dialog (enable at shop / edit shop-level fields — owner only)
  const [productTarget, setProductTarget] = useState<ProductTarget>(null);
  const [form, setForm] = useState<ShopProductForm>(emptyShopProductForm());
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // restock dialog (shop-product batch — owner only)
  const [restockOpen, setRestockOpen] = useState(false);
  const [restockShopProduct, setRestockShopProduct] = useState<ShopProduct | null>(null);
  const [restockQty, setRestockQty] = useState("");
  const [restockCost, setRestockCost] = useState("");
  const [restockBatchNo, setRestockBatchNo] = useState("");
  const [restockExpiryDate, setRestockExpiryDate] = useState("");
  const [restockMrp, setRestockMrp] = useState("");
  const [restockSaving, setRestockSaving] = useState(false);
  const [restockError, setRestockError] = useState("");

  // import dialog (master catalog — owner only in this screen)
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState("");

  // Refresh the grant from the server; persisted client state can be stale.
  useEffect(() => {
    if (role !== "STAFF") return;
    let cancelled = false;
    fetchMe()
      .then((data) => {
        if (cancelled || !data.user) return;
        const state = useAuthStore.getState();
        if (state.user) useAuthStore.setState({ user: { ...state.user, canManageInventory: Boolean(data.user.canManageInventory) } });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setGrantChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [role]);

  const query = useMemo(() => (search.trim().length >= SEARCH_MIN && !search.startsWith(" ") ? search.trim() : undefined), [search]);

  const loadCatalog = useCallback(async (pg: number) => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchShopProductsPaged(
        { search: query, category: category !== "All" ? category : undefined, limit: PAGE_LIMIT, page: pg, stock: tab === "low" ? "low" : undefined },
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      setShopProducts(data.shopProducts);
      setTotal(data.total);
      setPage(data.page);
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      setError(toUserFacingError(e, "Failed to load inventory"));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [query, category, tab]);

  const loadMaster = useCallback(async (pg: number) => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMasterProducts(
        { search: query, category: category !== "All" ? category : undefined, isActive: true, limit: PAGE_LIMIT, page: pg },
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      setMasterProducts(data.masterProducts);
      setTotal(data.total);
      setPage(data.page);
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      setError(toUserFacingError(e, "Failed to load products"));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [query, category]);

  const loadCurrent = useCallback(async (pg: number) => {
    if (tab === "add" && capabilities.enable) await loadMaster(pg);
    else await loadCatalog(pg);
  }, [tab, capabilities.enable, loadMaster, loadCatalog]);

  const loadMeta = useCallback(async () => {
    try {
      setMeta(await fetchShopProductsMeta());
    } catch {
      // stats keep their last good values
    }
  }, []);

  const loadEnabledIds = useCallback(async () => {
    try {
      const data = await fetchShopProducts({ isEnabled: true, limit: 500 });
      setEnabledMasterIds(new Set(data.shopProducts.map((sp) => sp.masterProductId)));
    } catch {
      // best-effort; the Add tab still lists master products
    }
  }, []);

  const loadBatches = useCallback(async () => {
    if (!capabilities.manage) return;
    try {
      const data = await fetchShopProductBatches({ activeOnly: true });
      setAllBatches(data.batches);
    } catch {
      // expiry badges are optional
    }
  }, [capabilities.manage]);

  // Reload when the view, search, category or grant changes. Pagination calls
  // loadCurrent explicitly so changing page never resets to page 1 here.
  useEffect(() => {
    if (!grantChecked || !capabilities.view) {
      setLoading(false);
      return;
    }
    void loadMeta();
    void loadEnabledIds();
    setPage(1);
    void loadCurrent(1);
  }, [grantChecked, capabilities.view, capabilities.enable, tab, query, category, loadCurrent, loadMeta, loadEnabledIds]);

  useEffect(() => {
    if (capabilities.manage) void loadBatches();
  }, [capabilities.manage, loadBatches]);

  useEffect(() => {
    const h = () => searchRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("focus-search", h);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("focus-search", h);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const switchTab = useCallback((t: InventoryTab) => {
    setTab(t);
    setPage(1);
  }, []);

  const goToPage = (pg: number) => {
    setPage(pg);
    void loadCurrent(pg);
  };

  const handleImmediate = (v: string) => {
    if (v.startsWith(" ")) return;
    setSearch(v);
    requestAnimationFrame(() => searchRef.current?.focus());
  };

  const handleDebouncedSearch = () => {
    setPage(1);
    requestAnimationFrame(() => searchRef.current?.focus());
  };

  const pickCategory = (cat: string) => {
    setCategory(cat);
    setPage(1);
  };

  const pickSort = (by: ProductSortBy, order: "asc" | "desc") => {
    setSortBy(by);
    setSortOrder(order);
  };

  const clearFilters = () => {
    setSearch("");
    setCategory("All");
    setPage(1);
  };

  const availableCategories = useMemo(() => {
    const cats = new Set<string>(meta.categories);
    for (const sp of shopProducts) {
      if (sp.masterProduct.category) cats.add(sp.masterProduct.category);
    }
    return ["All", ...Array.from(cats).sort()];
  }, [meta.categories, shopProducts]);

  const rows = useMemo<ShopProductView[]>(() => {
    const batchBySp = new Map<string, ShopProductBatch[]>();
    for (const b of allBatches) {
      const arr = batchBySp.get(b.shopProductId) ?? [];
      arr.push(b);
      batchBySp.set(b.shopProductId, arr);
    }
    const list = shopProducts.map((sp): ShopProductView => {
      const mp = sp.masterProduct;
      const stock = sp.stockQuantity ?? 0;
      const threshold = sp.lowStockThreshold ?? 10;
      const isOut = stock <= 0;
      const isLow = stock > 0 && stock <= threshold;
      const nearest = nearestBatchExpiry(batchBySp.get(sp.id) ?? []);
      return {
        id: sp.id,
        name: mp.name,
        category: mp.category,
        brand: mp.brand,
        barcode: sp.shopBarcode ?? mp.barcode,
        is_loose: mp.is_loose,
        unit: mp.unit,
        basePrice: mp.is_loose ? (sp.shopRatePerKg ?? sp.shopPrice ?? mp.ratePerKg ?? mp.basePrice) : mp.basePrice,
        imageUrl: mp.imageUrl,
        preset_weights: mp.preset_weights,
        preset_prices: mp.preset_prices,
        isActive: mp.isActive,
        shopProductId: sp.id,
        isEnabled: sp.isEnabled,
        shopPrice: sp.shopPrice ?? mp.basePrice ?? 0,
        costPrice: sp.costPrice ?? 0,
        stockQuantity: stock,
        lowStockThreshold: threshold,
        shopBarcode: sp.shopBarcode,
        isOnline: sp.isOnline,
        onlinePrice: sp.onlinePrice,
        status: isOut ? "out" : isLow ? "low" : "ok",
        isLow,
        isOut,
        nearestExpiry: nearest?.expiryDate ?? null,
        expiryStatus: nearest?.status ?? "ok",
        createdAt: sp.createdAt,
      };
    });
    const factor = sortOrder === "asc" ? 1 : -1;
    if (sortBy === "stock") list.sort((a, b) => ((a.stockQuantity ?? 0) - (b.stockQuantity ?? 0)) * factor);
    else if (sortBy === "category") list.sort((a, b) => a.category.localeCompare(b.category) * factor);
    else if (sortBy === "recent") list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) * factor);
    else if (sortBy === "price") list.sort((a, b) => ((a.shopPrice ?? a.basePrice ?? 0) - (b.shopPrice ?? b.basePrice ?? 0)) * factor);
    else list.sort((a, b) => a.name.localeCompare(b.name) * factor);
    return list;
  }, [shopProducts, allBatches, sortBy, sortOrder]);

  const masterRows = useMemo(() => {
    const list = [...masterProducts];
    const factor = sortOrder === "asc" ? 1 : -1;
    if (sortBy === "price") list.sort((a, b) => ((a.basePrice ?? 0) - (b.basePrice ?? 0)) * factor);
    else if (sortBy === "category") list.sort((a, b) => a.category.localeCompare(b.category) * factor);
    else if (sortBy === "recent") list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) * factor);
    else list.sort((a, b) => a.name.localeCompare(b.name) * factor);
    return list;
  }, [masterProducts, sortBy, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  const refresh = async () => {
    await loadCurrent(page);
    void loadMeta();
    void loadEnabledIds();
  };

  const handleAdjust = async (p: ShopProductView, delta: number) => {
    if (!capabilities.adjustStock) return;
    const sp = shopProducts.find((s) => s.id === p.shopProductId);
    if (!sp || (await block())) return;
    try {
      await adjustStock(sp.id, delta);
      await refresh();
    } catch (e) {
      showToast(toastAlert(e, "Stock update failed"));
    }
  };

  const handleToggleEnable = async (p: ShopProductView, enable: boolean) => {
    if (!capabilities.enable) return;
    const sp = shopProducts.find((s) => s.id === p.shopProductId);
    if (!sp || (await block())) return;
    try {
      await updateShopProduct(sp.id, { isEnabled: enable });
      await refresh();
    } catch (e) {
      showToast(toastAlert(e, "Action failed"));
    }
  };

  const openEdit = (p: ShopProductView) => {
    if (!capabilities.manage) return;
    const sp = shopProducts.find((s) => s.id === p.shopProductId);
    if (!sp) return;
    setProductTarget({ kind: "edit", shopProduct: sp });
    setForm({
      shopPrice: sp.shopPrice != null ? String(sp.shopPrice) : "",
      ratePerKg: sp.shopRatePerKg != null ? String(sp.shopRatePerKg) : String(sp.masterProduct.ratePerKg ?? ""),
      costPrice: String(sp.costPrice ?? 0),
      lowStockThreshold: String(sp.lowStockThreshold ?? 10),
      shopBarcode: sp.shopBarcode ?? "",
      isOnline: sp.isOnline,
      onlinePrice: sp.onlinePrice != null ? String(sp.onlinePrice) : "",
    });
    setFormError("");
  };

  const enableDirect = async (mp: MasterProduct) => {
    if (!capabilities.enable || (await block())) return;
    try {
      await enableShopProduct({ masterProductId: mp.id });
      showToast({ title: "Product enabled", description: mp.name, category: "success" });
      await refresh();
    } catch (e) {
      showToast(toastAlert(e, "Action failed"));
    }
  };

  const openEnable = (mp: MasterProduct) => {
    if (!capabilities.enable) return;
    if (!capabilities.manage) {
      void enableDirect(mp);
      return;
    }
    setProductTarget({ kind: "enable", master: mp });
    setForm({
      ...emptyShopProductForm(),
      shopPrice: mp.basePrice != null ? String(mp.basePrice) : "",
      ratePerKg: mp.ratePerKg != null ? String(mp.ratePerKg) : "",
    });
    setFormError("");
  };

  const handleSaveProduct = async () => {
    if (!productTarget || !capabilities.manage || (await block())) return;
    const isLoose = productTarget.kind === "edit" ? productTarget.shopProduct.masterProduct.is_loose : productTarget.master.is_loose;
    const price = Number(isLoose ? form.ratePerKg : form.shopPrice);
    const cost = Number(form.costPrice);
    const threshold = Number(form.lowStockThreshold);
    if (!Number.isFinite(price) || price < 0) return setFormError("Selling price must be 0 or more");
    if (!Number.isFinite(cost) || cost < 0) return setFormError("Buy price must be 0 or more");
    if (!Number.isFinite(threshold) || threshold < 0) return setFormError("Low-stock threshold must be 0 or more");
    setFormError("");
    setSaving(true);
    try {
      const onlinePrice = form.isOnline && form.onlinePrice.trim() !== "" ? Number(form.onlinePrice) : null;
      if (productTarget.kind === "enable") {
        await enableShopProduct({
          masterProductId: productTarget.master.id,
          shopPrice: price,
          costPrice: cost,
          lowStockThreshold: threshold,
          shopBarcode: form.shopBarcode.trim() || undefined,
          isOnline: form.isOnline,
          onlinePrice: onlinePrice ?? undefined,
        });
      } else {
        await updateShopProduct(productTarget.shopProduct.id, {
          shopPrice: price,
          costPrice: cost,
          lowStockThreshold: threshold,
          shopBarcode: form.shopBarcode.trim() || null,
          isOnline: form.isOnline,
          onlinePrice,
        });
      }
      setProductTarget(null);
      await refresh();
    } catch (e) {
      setFormError(errorMessage(e, "Failed to save product"));
    } finally {
      setSaving(false);
    }
  };

  const openRestock = (p: ShopProductView) => {
    if (!capabilities.manage) return;
    const sp = shopProducts.find((s) => s.id === p.shopProductId);
    if (!sp) return;
    setRestockShopProduct(sp);
    setRestockQty("");
    setRestockBatchNo("");
    setRestockExpiryDate("");
    setRestockMrp("");
    setRestockCost(String(sp.costPrice ?? 0));
    setRestockError("");
    setRestockOpen(true);
  };

  const handleRestock = async () => {
    if (!restockShopProduct || !capabilities.manage || (await block())) return;
    setRestockError("");
    const add = Number(restockQty);
    if (!restockQty || !Number.isFinite(add) || add <= 0) return setRestockError("Enter a valid quantity");
    if (!restockShopProduct.masterProduct.is_loose && !restockBatchNo.trim()) return setRestockError("Batch number is required");
    const mrp = restockMrp.trim() !== "" ? Number(restockMrp) : null;
    if (mrp != null && (!Number.isFinite(mrp) || mrp < 0)) return setRestockError("MRP must be 0 or more");
    const cost = restockCost.trim() !== "" ? Number(restockCost) : restockShopProduct.costPrice;
    if (!Number.isFinite(cost) || cost < 0) return setRestockError("Buy price must be 0 or more");
    setRestockSaving(true);
    try {
      await createShopProductBatch({
        shopProductId: restockShopProduct.id,
        batchNo: restockBatchNo.trim(),
        expiryDate: restockExpiryDate.trim() !== "" ? restockExpiryDate : null,
        mrp,
        costPrice: cost,
        quantity: add,
      });
      setRestockOpen(false);
      setRestockShopProduct(null);
      await loadBatches();
      await refresh();
    } catch (e) {
      setRestockError(errorMessage(e, "Restock failed"));
    } finally {
      setRestockSaving(false);
    }
  };

  const handleDelete = async (p: ShopProductView) => {
    if (!capabilities.manage || (await block())) return;
    const ok = await confirm({
      title: `Remove "${p.name}"?`,
      description: "Hidden from this shop. Past orders keep history.",
      confirmText: "Remove",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteShopProduct(p.shopProductId!);
      await refresh();
    } catch (e) {
      await notify(errorAlert(e, "Remove failed"));
    }
  };

  const handleExport = () => {
    try {
      const rowsToExport = tab === "add"
        ? masterRows.map((mp) => ({ name: mp.name, category: mp.category, barcode: mp.barcode, is_loose: mp.is_loose, unit: mp.unit, price: mp.basePrice }))
        : rows.map((p) => ({ name: p.name, category: p.category, barcode: p.shopBarcode ?? p.barcode, is_loose: p.is_loose, unit: p.unit, price: p.shopPrice ?? p.basePrice, stockQuantity: p.stockQuantity, lowStockThreshold: p.lowStockThreshold, isEnabled: p.isEnabled }));
      if (rowsToExport.length === 0) return;
      const headers = Object.keys(rowsToExport[0]!).join(",");
      const body = rowsToExport.map((r) => Object.values(r).map((v) => (v == null ? "" : String(v))).join(",")).join("\n");
      downloadCsv(`inventory-${new Date().toISOString().slice(0, 10)}.csv`, `${headers}\n${body}`);
    } catch (e) {
      showToast(toastAlert(e, "Export failed"));
    }
  };

  const handleImport = async (importRows: Array<Record<string, string>>) => {
    if (!capabilities.manage || (await block())) return;
    setImporting(true);
    setImportProgress("");
    try {
      const items: Record<string, unknown>[] = [];
      let skipped = 0;
      for (const r of importRows) {
        const name = (r.name || "").trim();
        if (!name) { skipped++; continue; }
        const typeRaw = (r.type || r.kind || "packaged").toLowerCase();
        const isLoose = typeRaw.startsWith("loose");
        const sell = Number(r.sellprice ?? r.sellPrice ?? r.price ?? r.rate ?? "");
        const cost = Number(r.costprice ?? r.costPrice ?? r.cost ?? 0);
        if (isLoose && (!sell || sell <= 0)) { skipped++; continue; }
        if (!isLoose && (isNaN(sell) || sell < 0)) { skipped++; continue; }
        if (isNaN(cost) || cost < 0) { skipped++; continue; }
        items.push({
          name,
          category: (r.category || "Staples").trim() || "Staples",
          brand: (r.brand || "").trim() || null,
          barcode: (r.barcode || "").trim() || null,
          is_loose: isLoose,
          unit: (r.unit || (isLoose ? "kg" : "pcs")).trim() || "pcs",
          basePrice: sell,
          imageUrl: (r.imageurl || r.photo || "").trim() || null,
        });
      }
      setImportProgress(`Uploading ${items.length} rows…`);
      const res = await createMasterProductsBatch(items);
      setImportOpen(false);
      await refresh();
      showToast({ title: `Import done: ${res.count} added`, description: skipped ? `${skipped} rows skipped` : undefined, category: "success" });
    } catch (e) {
      showToast(toastAlert(e, "Import failed"));
    } finally {
      setImporting(false);
      setImportProgress("");
    }
  };

  const isFiltered = search.trim() !== "" || category !== "All";

  return (
    <div className="flex-1 flex flex-col overflow-auto p-4 pb-6 min-h-0">
      {!grantChecked ? (
        <div className="flex-1 flex items-center justify-center p-8 text-sm text-muted-foreground">Checking inventory access…</div>
      ) : !capabilities.view ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <Card className="max-w-md w-full">
            <CardContent className="p-6 text-center">
              <Shield className="w-10 h-10 mx-auto text-destructive mb-3" />
              <div className="font-semibold">Access Denied</div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <>
          <div className="max-w-7xl mx-auto space-y-4 w-full flex-1 flex flex-col min-h-0">
            <InventoryStats
              total={meta.total}
              low={meta.low}
              out={meta.out}
              categories={meta.categories.length}
              stockValueSell={undefined}
              stockValueCost={undefined}
              showCost={capabilities.manage}
              activeTab={tab}
              onTab={(t) => switchTab(t)}
            />

            <InventoryToolbar
              tab={tab}
              onTab={switchTab}
              capabilities={capabilities}
              lowCount={meta.low}
              search={search}
              onSearchChange={handleImmediate}
              onSearch={handleDebouncedSearch}
              onClearSearch={() => { setSearch(""); }}
              onFocusSearch={(q) => { setSearch(q); }}
              searchRef={searchRef}
              categories={availableCategories}
              category={category}
              onCategory={pickCategory}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSort={pickSort}
              onExport={handleExport}
              onImportClick={() => setImportOpen(true)}
              offline={offline}
              offlineReason={reason}
              resultCount={tab === "add" ? masterRows.length : rows.length}
            />

            {tab === "low" && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {meta.low} {meta.low === 1 ? "product is" : "products are"} at or below the low-stock threshold.
              </div>
            )}

            <Card className="py-0 overflow-hidden flex-1 flex flex-col min-h-0">
              <CardHeader className="py-4 border-b bg-muted/10 flex-row items-center justify-between">
                <CardTitle className="text-[15px] flex items-center gap-2">
                  <Package className="w-5 h-5 text-primary" />
                  {tab === "add" ? "Master catalog" : tab === "low" ? "Low stock" : "My catalog"}
                  <Badge variant="outline" className="ml-2 font-normal text-sm px-2.5 py-0.5">{total} items</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 flex-1 flex flex-col min-h-0 overflow-hidden">
                {loading ? (
                  <div className="py-16 text-center text-sm text-muted-foreground">Loading…</div>
                ) : error ? (
                  <div className="py-10 text-center">
                    <ErrorMessage message={error.message} retryable={error.retryable} onRetry={() => void loadCurrent(page)} className="text-sm font-medium justify-center" />
                  </div>
                ) : (tab === "add" ? masterRows.length === 0 : rows.length === 0) ? (
                  <div className="py-16 text-center">
                    <div className="text-sm font-medium">{tab === "add" ? "No products found" : tab === "low" ? "No low-stock products" : "No products in your catalog"}</div>
                    {isFiltered && (
                      <Button variant="outline" size="sm" className="mt-4" onClick={clearFilters}>Clear filters</Button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-auto flex-1 min-h-95 max-h-[68vh] lg:max-h-[72vh]">
                    {tab === "add" ? (
                      <AddProductsTable
                        products={masterRows}
                        enabledIds={enabledMasterIds}
                        offline={offline}
                        offlineReason={reason}
                        onEnable={openEnable}
                      />
                    ) : (
                      <ProductTable
                        products={rows}
                        capabilities={capabilities}
                        offline={offline}
                        offlineReason={reason}
                        onAdjust={(p, d) => void handleAdjust(p, d)}
                        onRestock={openRestock}
                        onEdit={openEdit}
                        onDelete={(p) => void handleDelete(p)}
                        onToggleEnable={(p, enable) => void handleToggleEnable(p, enable)}
                      />
                    )}
                  </div>
                )}
                {totalPages > 1 && !loading && !error && (
                  <div className="flex items-center justify-between px-4 py-2.5 border-t bg-muted/20">
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      Page {page} of {totalPages} • {total} total
                    </span>
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="sm" className="h-8" disabled={page <= 1 || loading} onClick={() => goToPage(page - 1)} aria-label="Previous page">
                        <ChevronLeft className="w-4 h-4" /> Prev
                      </Button>
                      <Button variant="outline" size="sm" className="h-8" disabled={page >= totalPages || loading} onClick={() => goToPage(page + 1)} aria-label="Next page">
                        Next <ChevronRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {productTarget && capabilities.manage && (
            <ProductDialog
              open
              onOpenChange={(v) => { if (!v) setProductTarget(null); }}
              name={productTarget.kind === "edit" ? productTarget.shopProduct.masterProduct.name : productTarget.master.name}
              category={productTarget.kind === "edit" ? productTarget.shopProduct.masterProduct.category : productTarget.master.category}
              unit={productTarget.kind === "edit" ? productTarget.shopProduct.masterProduct.unit : productTarget.master.unit}
              isLoose={productTarget.kind === "edit" ? productTarget.shopProduct.masterProduct.is_loose : productTarget.master.is_loose}
              editing={productTarget.kind === "edit"}
              form={form}
              setForm={setForm}
              formError={formError}
              saving={saving}
              offline={offline}
              offlineReason={reason}
              onSave={() => void handleSaveProduct()}
            />
          )}

          {capabilities.manage && (
            <RestockDialog
              open={restockOpen}
              onOpenChange={setRestockOpen}
              product={restockProduct(restockShopProduct)}
              qty={restockQty}
              setQty={setRestockQty}
              cost={restockCost}
              setCost={setRestockCost}
              batchNo={restockBatchNo}
              setBatchNo={setRestockBatchNo}
              expiryDate={restockExpiryDate}
              setExpiryDate={setRestockExpiryDate}
              mrp={restockMrp}
              setMrp={setRestockMrp}
              saving={restockSaving}
              error={restockError}
              offline={offline}
              offlineReason={reason}
              onSave={() => void handleRestock()}
            />
          )}

          {capabilities.manage && (
            <ImportDialog
              open={importOpen}
              onOpenChange={setImportOpen}
              importing={importing}
              progress={importProgress}
              onImport={(importRows) => void handleImport(importRows)}
            />
          )}
        </>
      )}
    </div>
  );
}
