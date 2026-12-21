"use client";

import PageContainer from "@/components/PageContainer";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Package,
  Pencil,
  Plus,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErrorMessage } from "@/components/ui/error-message";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatCard } from "@/components/ui/stat-card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useConfirm } from "@/components/confirm-dialog";
import RefreshButton from "@/components/RefreshButton";
import { useOfflineBlock } from "@/hooks/useOfflineBlock";
import { fetchMasterProducts } from "@/lib/api";
import {
  createOnlineListing,
  deleteOnlineListing,
  fetchOnlineListings,
  money,
  num,
  updateOnlineListing,
  type OnlineListing,
} from "@/lib/onlineApi";
import { isOnlineOwner } from "@/lib/roles";
import { errorMessage } from "@/lib/userFacingError";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import type { MasterProduct } from "@/types";

const LIMIT = 25;

type StatusFilter = "all" | "enabled" | "disabled" | "in" | "out";
type Counts = { total: number; enabled: number; inStock: number; outOfStock: number };

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All products" },
  { value: "enabled", label: "Visible online" },
  { value: "disabled", label: "Hidden" },
  { value: "in", label: "In stock" },
  { value: "out", label: "Out of stock" },
];

function stockTone(listing: OnlineListing): "out" | "low" | "ok" | "none" {
  if (!listing.stock) return "none";
  const qty = num(listing.stock.stockQuantity);
  if (qty <= 0) return "out";
  if (qty <= num(listing.stock.lowStockThreshold)) return "low";
  return "ok";
}

function ProductThumb({ src, name }: { src?: string | null; name: string }) {
  return (
    <div
      role="img"
      aria-label={name}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted/40 bg-cover bg-center"
      style={src ? { backgroundImage: `url("${src}")` } : undefined}
    >
      {!src && <ImageIcon className="h-4 w-4 text-muted-foreground" />}
    </div>
  );
}

function StockCell({ listing }: { listing: OnlineListing }) {
  const tone = stockTone(listing);
  if (!listing.stock) return <span className="text-xs text-muted-foreground">Not stocked</span>;
  const qty = num(listing.stock.stockQuantity);
  const threshold = num(listing.stock.lowStockThreshold);
  return (
    <div className="inline-flex flex-col items-center gap-1">
      <span
        className={cn(
          "inline-flex h-9 min-w-[64px] items-center justify-center rounded-md border px-2 font-mono text-sm font-bold tabular-nums",
          tone === "out"
            ? "border-destructive/30 bg-destructive/10 text-destructive"
            : tone === "low"
              ? "border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-200"
              : "border-border bg-muted/40",
        )}
      >
        {qty}
      </span>
      <span
        className={cn(
          "text-[11px] tabular-nums",
          tone === "out"
            ? "font-semibold text-destructive"
            : tone === "low"
              ? "font-semibold text-amber-700 dark:text-amber-300"
              : "text-muted-foreground",
        )}
      >
        {tone === "out"
          ? "Out of stock"
          : tone === "low"
            ? `Low • warn ≤ ${threshold}`
            : `${listing.masterProduct.unit || "pcs"} available`}
      </span>
    </div>
  );
}

export default function OnlineListingsPage() {
  const user = useAuthStore((s) => s.user);
  const canWrite = isOnlineOwner(user?.role) || user?.role === "SUPER_ADMIN";
  const { confirm } = useConfirm();
  const { offline, block, reason } = useOfflineBlock();

  const [listings, setListings] = useState<OnlineListing[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [fulfilmentShopId, setFulfilmentShopId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<OnlineListing | null>(null);
  const [masterQuery, setMasterQuery] = useState("");
  const [masters, setMasters] = useState<MasterProduct[]>([]);
  const [masterId, setMasterId] = useState("");
  const [price, setPrice] = useState("");
  const [rate, setRate] = useState("");
  const [isEnabled, setIsEnabled] = useState(true);
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchOnlineListings({
        search: search.trim() || undefined,
        category: category || undefined,
        isEnabled: status === "enabled" ? "true" : status === "disabled" ? "false" : undefined,
        stock: status === "in" || status === "out" ? status : undefined,
        page,
        limit: LIMIT,
      });
      setListings(res.listings);
      setTotal(res.total);
      setCounts(res.counts);
      setCategories(res.categories);
      setFulfilmentShopId(res.fulfilmentShopId);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [search, category, status, page]);

  useEffect(() => {
    void load();
  }, [load]);

  // Only the add dialog needs the master catalog picker.
  useEffect(() => {
    if (!open || editing) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetchMasterProducts({
          search: masterQuery.trim() || undefined,
          isActive: true,
          limit: 30,
        });
        if (!cancelled) setMasters(res.masterProducts);
      } catch {
        if (!cancelled) setMasters([]);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, editing, masterQuery]);

  const selectedMaster = editing ? editing.masterProduct : (masters.find((m) => m.id === masterId) ?? null);
  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  const isFiltered = Boolean(search) || Boolean(category) || status !== "all";

  function openAdd() {
    setEditing(null);
    setMasterQuery("");
    setMasters([]);
    setMasterId("");
    setPrice("");
    setRate("");
    setIsEnabled(true);
    setDescription("");
    setDialogError(null);
    setOpen(true);
  }

  function openEdit(listing: OnlineListing) {
    if (!canWrite) return;
    setEditing(listing);
    setMasterId(listing.masterProductId);
    setPrice(listing.price == null ? "" : String(listing.price));
    setRate(listing.ratePerKg == null ? "" : String(listing.ratePerKg));
    setIsEnabled(listing.isEnabled);
    setDescription(listing.description ?? "");
    setDialogError(null);
    setOpen(true);
  }

  async function save() {
    if (!canWrite || (await block())) return;
    if (!editing && !masterId) return setDialogError("Choose a product first.");
    const loose = Boolean(selectedMaster?.is_loose);
    if (loose && rate.trim() === "") return setDialogError("Enter the online rate per kg.");
    if (!loose && price.trim() === "") return setDialogError("Enter the online price.");
    const priceNum = price.trim() === "" ? null : Number(price);
    const rateNum = rate.trim() === "" ? null : Number(rate);
    if (priceNum != null && (!Number.isFinite(priceNum) || priceNum < 0)) {
      return setDialogError("Online price must be 0 or more.");
    }
    if (rateNum != null && (!Number.isFinite(rateNum) || rateNum < 0)) {
      return setDialogError("Online rate must be 0 or more.");
    }
    setSaving(true);
    setDialogError(null);
    try {
      const payload = {
        price: priceNum,
        ratePerKg: rateNum,
        isEnabled,
        description: description.trim() || null,
      };
      if (editing) await updateOnlineListing(editing.id, payload);
      else await createOnlineListing({ masterProductId: masterId, ...payload });
      setOpen(false);
      await load();
    } catch (e) {
      setDialogError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function toggle(listing: OnlineListing) {
    if (!canWrite || (await block())) return;
    setTogglingId(listing.id);
    try {
      const next = !listing.isEnabled;
      await updateOnlineListing(listing.id, { isEnabled: next });
      setListings((prev) => prev.map((x) => (x.id === listing.id ? { ...x, isEnabled: next } : x)));
      setCounts((c) => (c ? { ...c, enabled: Math.max(0, c.enabled + (next ? 1 : -1)) } : c));
    } catch (e) {
      setError(errorMessage(e));
      await load();
    } finally {
      setTogglingId(null);
    }
  }

  async function remove(listing: OnlineListing) {
    if (!canWrite || (await block())) return;
    const ok = await confirm({
      title: "Remove from the online catalog?",
      description: `${listing.masterProduct.name} will stop appearing in the online store. Offline stock and pricing are not affected.`,
      confirmText: "Remove",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteOnlineListing(listing.id);
      if (listings.length === 1 && page > 1) setPage((p) => p - 1);
      else await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setCategory("");
    setStatus("all");
    setPage(1);
  }

  return (
    <PageContainer>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-base font-semibold">
            <Package className="h-4 w-4 text-primary" /> Online catalog
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            One brand-wide price per product. This is separate from every shop&apos;s offline price.
          </p>
        </div>
        <div className="flex gap-2">
          <RefreshButton onClick={() => void load()} loading={loading} />
          {canWrite && (
            <Button size="sm" onClick={openAdd}>
              <Plus /> Add product
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Catalog products" value={counts?.total ?? "—"} icon={Package} />
        <StatCard label="Visible online" value={counts?.enabled ?? "—"} icon={ToggleRight} />
        <StatCard label="In stock" value={counts?.inStock ?? "—"} icon={Check} />
        <StatCard
          label="Out of stock"
          value={counts?.outOfStock ?? "—"}
          icon={AlertTriangle}
          iconBg={counts?.outOfStock ? "bg-amber-500/10 border-amber-500/20 text-amber-600" : undefined}
        />
      </div>

      {fulfilmentShopId === null && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            No storefront shop is configured. Online stock and orders need one.{" "}
            <Link href="/admin/storefront" className="font-medium underline">
              Open settings
            </Link>
          </span>
        </div>
      )}

      <Card className="border-primary/20 py-0 ring-1 ring-primary/5">
        <CardContent className="space-y-2.5 p-2">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <form
              className="flex flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setSearch(searchInput.trim());
              }}
            >
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search name, barcode or brand"
                  className="h-10 pl-8"
                />
              </div>
              <Button type="submit" variant="outline" className="h-10">
                Search
              </Button>
            </form>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={category || "all"}
                onValueChange={(v) => {
                  if (!v) return;
                  setPage(1);
                  setCategory(v === "all" ? "" : v);
                }}
              >
                <SelectTrigger className="h-10 min-w-40 text-sm" aria-label="Filter by category">
                  <SelectValue>{category || "All categories"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={status}
                onValueChange={(v) => {
                  if (!v) return;
                  setPage(1);
                  setStatus(v as StatusFilter);
                }}
              >
                <SelectTrigger className="h-10 min-w-40 text-sm" aria-label="Filter by status">
                  <SelectValue>{STATUS_OPTIONS.find((o) => o.value === status)?.label ?? "All products"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isFiltered && (
                <Button variant="ghost" className="h-10" onClick={clearFilters}>
                  Clear
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden py-0">
        <CardHeader className="flex-row items-center justify-between border-b bg-muted/10 py-4">
          <CardTitle className="flex items-center gap-2 text-[15px]">
            <Package className="h-5 w-5 text-primary" /> Online catalog
            <Badge variant="outline" className="ml-2 px-2.5 py-0.5 text-sm font-normal">
              {total} items
            </Badge>
          </CardTitle>
          <span className="hidden text-[11px] tabular-nums text-muted-foreground sm:block">
            Page {page} of {totalPages}
          </span>
        </CardHeader>
        <CardContent className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
          {error ? (
            <div className="py-10 text-center">
              <ErrorMessage message={error} retryable onRetry={() => void load()} className="justify-center" />
            </div>
          ) : loading ? (
            <div className="py-16 text-center text-sm text-muted-foreground">Loading catalog…</div>
          ) : listings.length === 0 ? (
            <div className="py-16 text-center">
              <Package className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
              <div className="text-sm font-medium">No products in the online catalog</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {isFiltered ? "Nothing matches these filters." : "Add a master product to start selling online."}
              </p>
              {isFiltered ? (
                <Button variant="outline" size="sm" className="mt-4" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : canWrite ? (
                <Button size="sm" className="mt-4" onClick={openAdd}>
                  <Plus /> Add product
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="max-h-[68vh] min-h-95 flex-1 overflow-auto lg:max-h-[72vh]">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card shadow-sm">
                  <TableRow className="h-12 border-b hover:bg-transparent">
                    <TableHead className="min-w-[240px] px-4 text-[13px] font-semibold">Product</TableHead>
                    <TableHead className="hidden text-[13px] font-semibold lg:table-cell">Category</TableHead>
                    <TableHead className="hidden text-[13px] font-semibold md:table-cell">Type</TableHead>
                    <TableHead className="text-right text-[13px] font-semibold">Online price</TableHead>
                    <TableHead className="min-w-[140px] text-center text-[13px] font-semibold">Storefront stock</TableHead>
                    <TableHead className="w-16 text-center text-[13px] font-semibold">Visible</TableHead>
                    {canWrite && <TableHead className="px-4 text-right text-[13px] font-semibold">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listings.map((l) => {
                    const tone = stockTone(l);
                    const image = l.imageUrl ?? l.masterProduct.imageUrl;
                    return (
                      <TableRow
                        key={l.id}
                        className={cn("h-[68px]", !l.isEnabled && "bg-muted/30", tone === "out" && "bg-destructive/[0.04]")}
                      >
                        <TableCell className="max-w-[320px] px-4 py-3">
                          <div className="flex items-center gap-3">
                            <ProductThumb src={image} name={l.masterProduct.name} />
                            <div className="min-w-0">
                              {canWrite ? (
                                <button
                                  className="line-clamp-1 text-left text-sm font-semibold leading-tight hover:text-primary hover:underline underline-offset-2"
                                  onClick={() => openEdit(l)}
                                  title={`Edit ${l.masterProduct.name}`}
                                >
                                  {l.masterProduct.name}
                                </button>
                              ) : (
                                <span className="line-clamp-1 text-sm font-semibold leading-tight">{l.masterProduct.name}</span>
                              )}
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <span className="text-xs text-muted-foreground">
                                  {l.masterProduct.unit}
                                  {l.masterProduct.brand ? ` • ${l.masterProduct.brand}` : ""}
                                </span>
                                {l.masterProduct.barcode && (
                                  <span className="font-mono text-[11px] text-muted-foreground">• {l.masterProduct.barcode}</span>
                                )}
                                {!l.isEnabled && (
                                  <Badge variant="outline" className="h-5 border-muted px-1.5 text-[10px]">
                                    Hidden
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <span className="text-[13px] text-muted-foreground">{l.masterProduct.category}</span>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <Badge variant="secondary" className="text-[11px]">
                            {l.masterProduct.is_loose ? "Loose /kg" : "Packaged"}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right align-top py-3">
                          <div className="text-sm font-bold tabular-nums">
                            {l.masterProduct.is_loose
                              ? l.ratePerKg == null
                                ? "Not set"
                                : `₹${money(l.ratePerKg)}/kg`
                              : l.price == null
                                ? "Not set"
                                : `₹${money(l.price)}`}
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted-foreground">
                            {l.masterProduct.is_loose ? "per kg" : l.masterProduct.unit}
                          </div>
                        </TableCell>
                        <TableCell className="text-center align-top py-3">
                          <StockCell listing={l} />
                        </TableCell>
                        <TableCell className="text-center align-top py-3">
                          {canWrite ? (
                            <Button
                              variant={l.isEnabled ? "default" : "outline"}
                              size="icon-sm"
                              className="h-8 w-8"
                              onClick={() => void toggle(l)}
                              disabled={togglingId === l.id || offline}
                              title={offline ? reason : l.isEnabled ? "Hide from online store" : "Show in online store"}
                            >
                              {l.isEnabled ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                            </Button>
                          ) : (
                            <Badge variant={l.isEnabled ? "default" : "outline"}>{l.isEnabled ? "Visible" : "Hidden"}</Badge>
                          )}
                        </TableCell>
                        {canWrite && (
                          <TableCell className="px-4 text-right align-middle">
                            <div className="flex justify-end gap-1.5">
                              <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => openEdit(l)} title="Edit listing">
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 text-destructive hover:bg-destructive/10"
                                onClick={() => void remove(l)}
                                disabled={offline}
                                title={offline ? reason : "Remove from online catalog"}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {!loading && !error && (
            <div className="flex items-center justify-between border-t bg-muted/20 px-4 py-2.5">
              <span className="text-[11px] tabular-nums text-muted-foreground">
                Page {page} of {totalPages} • {total} total
              </span>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="sm" className="h-8" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button variant="outline" size="sm" className="h-8" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit online listing" : "Add to online catalog"}</DialogTitle>
            <DialogDescription>
              The online price is independent of the shop price and never inherits it.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {!editing && (
              <div className="space-y-2">
                <Label>Master product</Label>
                <Input
                  value={masterQuery}
                  onChange={(e) => setMasterQuery(e.target.value)}
                  placeholder="Search the master catalog…"
                />
                <div className="max-h-56 divide-y overflow-auto rounded-md border">
                  {masters.length === 0 ? (
                    <p className="p-3 text-sm text-muted-foreground">No matching products</p>
                  ) : (
                    masters.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMasterId(m.id)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted/60",
                          masterId === m.id && "bg-primary/5",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{m.name}</span>
                          <span className="block text-[11px] text-muted-foreground">
                            {m.category} • {m.unit}
                            {m.is_loose ? " • loose" : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {m.is_loose ? `₹${money(m.ratePerKg)}/kg` : `₹${money(m.basePrice)}`}
                        </span>
                        {masterId === m.id && <Check className="h-4 w-4 shrink-0 text-primary" />}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {selectedMaster && (
              <div className="rounded-md border bg-muted/30 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-medium">{selectedMaster.name}</div>
                  <Badge variant="secondary">{selectedMaster.is_loose ? "Loose /kg" : "Packaged"}</Badge>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {selectedMaster.category} • {selectedMaster.unit}
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  Offline reference:{" "}
                  <span className="font-medium tabular-nums text-foreground">
                    {selectedMaster.is_loose ? `₹${money(selectedMaster.ratePerKg)}/kg` : `₹${money(selectedMaster.basePrice)}`}
                  </span>{" "}
                  (not inherited)
                </div>
                {editing && (
                  <div className="mt-2 text-xs text-muted-foreground">
                    Storefront stock:{" "}
                    <span className="font-medium tabular-nums text-foreground">
                      {editing.stock ? `${num(editing.stock.stockQuantity)} ${selectedMaster.unit}` : "Not stocked"}
                    </span>
                  </div>
                )}
              </div>
            )}

            {selectedMaster && (
              <div className="grid gap-3 sm:grid-cols-2">
                {selectedMaster.is_loose ? (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="online-rate">Online rate per kg (₹)</Label>
                    <Input
                      id="online-rate"
                      type="number"
                      min="0"
                      step="0.01"
                      value={rate}
                      onChange={(e) => setRate(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="online-price">Online price (₹)</Label>
                    <Input
                      id="online-price"
                      type="number"
                      min="0"
                      step="0.01"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="online-description">Description (optional)</Label>
              <Input
                id="online-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Shown on the product page"
              />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
                className="size-4 rounded border-input"
              />
              Visible in the online store
            </label>

            {dialogError && <p className="text-sm text-destructive">{dialogError}</p>}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving || offline} title={offline ? reason : undefined}>
              {saving ? "Saving…" : editing ? "Save changes" : "Add to catalog"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
