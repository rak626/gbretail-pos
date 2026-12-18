"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useConfirm } from "@/components/confirm-dialog";
import { useOfflineBlock } from "@/hooks/useOfflineBlock";
import { fetchMasterProducts } from "@/lib/api";
import {
  createOnlineListing,
  deleteOnlineListing,
  fetchOnlineListings,
  money,
  updateOnlineListing,
  type OnlineListing,
  type OnlineListingPage,
} from "@/lib/onlineApi";
import { isOnlineOwner } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/lib/userFacingError";
import { useAuthStore } from "@/store/authStore";
import type { MasterProduct } from "@/types";

const LIMIT = 25;

type StatusFilter = "all" | "enabled" | "disabled" | "in" | "out";

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All products" },
  { value: "enabled", label: "Visible online" },
  { value: "disabled", label: "Hidden online" },
  { value: "in", label: "In stock" },
  { value: "out", label: "Out of stock" },
];

function priceLabel(l: OnlineListing): string {
  if (l.masterProduct.is_loose) return l.ratePerKg == null ? "Not set" : `₹${money(l.ratePerKg)}/kg`;
  return l.price == null ? "Not set" : `₹${money(l.price)}`;
}

function stockTone(l: OnlineListing): "out" | "low" | "ok" | "none" {
  if (!l.stock) return "none";
  if (l.stock.stockQuantity <= 0) return "out";
  if (l.stock.stockQuantity <= l.stock.lowStockThreshold) return "low";
  return "ok";
}

export default function OnlineListingsPage() {
  const user = useAuthStore((s) => s.user);
  const canWrite = isOnlineOwner(user?.role) || user?.role === "SUPER_ADMIN";
  const { confirm } = useConfirm();
  const { offline, block, reason } = useOfflineBlock();

  const [data, setData] = useState<OnlineListingPage | null>(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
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
        category: category !== "All" ? category : undefined,
        isEnabled: status === "enabled" ? "true" : status === "disabled" ? "false" : undefined,
        stock: status === "in" || status === "out" ? status : undefined,
        page,
        limit: LIMIT,
      });
      setData(res);
      if (res.total > 0 && (page - 1) * LIMIT >= res.total) setPage(1);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [search, category, status, page]);

  useEffect(() => {
    void load();
  }, [load]);

  // The add dialog searches the master catalog.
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

  const selectedMaster = editing ? editing.masterProduct : masters.find((m) => m.id === masterId) ?? null;

  function resetDialog() {
    setMasterQuery("");
    setMasters([]);
    setMasterId("");
    setPrice("");
    setRate("");
    setIsEnabled(true);
    setDescription("");
    setDialogError(null);
  }

  function openAdd() {
    setEditing(null);
    resetDialog();
    setOpen(true);
  }

  function openEdit(listing: OnlineListing) {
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
    if (await block()) return;
    if (!selectedMaster) {
      setDialogError("Choose a product first.");
      return;
    }
    if (selectedMaster.is_loose && rate.trim() === "") {
      setDialogError("Enter the online rate per kg.");
      return;
    }
    if (!selectedMaster.is_loose && price.trim() === "") {
      setDialogError("Enter the online price.");
      return;
    }
    setSaving(true);
    setDialogError(null);
    try {
      const payload = {
        price: price.trim() === "" ? null : Number(price),
        ratePerKg: rate.trim() === "" ? null : Number(rate),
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

  async function toggle(listing: OnlineListing, next: boolean) {
    if (!canWrite || (await block())) return;
    setTogglingId(listing.id);
    try {
      await updateOnlineListing(listing.id, { isEnabled: next });
      await load();
    } catch (e) {
      setError(errorMessage(e));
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
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const listings = data?.listings ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  const start = total === 0 ? 0 : (page - 1) * LIMIT + 1;
  const end = Math.min(page * LIMIT, total);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Online catalog</h1>
          <p className="text-sm text-muted-foreground">
            One brand-wide online price per product, separate from every shop&apos;s offline price.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={loading ? "animate-spin" : ""} /> Refresh
        </Button>
      </div>

      {!data?.fulfilmentShopId && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <AlertTriangle className="size-4 text-amber-600" />
          <span className="flex-1">No storefront shop is configured. Online stock and orders need one.</span>
          <Link href="/online/settings">
            <Button variant="outline" size="sm">
              <Settings /> Set up
            </Button>
          </Link>
        </div>
      )}

      <ErrorMessage message={error ?? ""} />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Catalog products" value={data?.counts.total ?? "—"} icon={Package} />
        <StatCard label="Visible online" value={data?.counts.enabled ?? "—"} icon={CheckCircle2} />
        <StatCard label="In stock" value={data?.counts.inStock ?? "—"} icon={Boxes} />
        <StatCard
          label="Out of stock"
          value={data?.counts.outOfStock ?? "—"}
          icon={AlertTriangle}
          iconBg={data?.counts.outOfStock ? "bg-amber-500/10 border-amber-500/20 text-amber-600" : undefined}
        />
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">Products ({total})</CardTitle>
            {canWrite && (
              <Button size="sm" onClick={openAdd}>
                <Plus /> Add product
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setSearch(searchInput);
              }}
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Name, barcode or brand"
                  className="h-9 w-64 pl-8"
                />
              </div>
              <Button type="submit" variant="outline" size="sm">
                Search
              </Button>
            </form>
            <select
              value={category}
              onChange={(e) => {
                setPage(1);
                setCategory(e.target.value);
              }}
              className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="All">All categories</option>
              {(data?.categories ?? []).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value as StatusFilter);
              }}
              className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading catalog…</p>
          ) : listings.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <Package className="size-8 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">No products match</p>
                <p className="text-xs text-muted-foreground">
                  {canWrite ? "Add a master product to sell it online." : "Try a different search or filter."}
                </p>
              </div>
              {canWrite && (
                <Button size="sm" onClick={openAdd}>
                  <Plus /> Add product
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Online price</TableHead>
                    <TableHead>Storefront stock</TableHead>
                    <TableHead>Visible</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listings.map((l) => {
                    const tone = stockTone(l);
                    return (
                      <TableRow key={l.id}>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-muted">
                              <Package className="size-4 text-muted-foreground" />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate font-medium">{l.masterProduct.name}</div>
                              <div className="truncate text-xs text-muted-foreground">
                                {[l.masterProduct.brand, l.masterProduct.barcode].filter(Boolean).join(" · ") ||
                                  "No brand or barcode"}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">{l.masterProduct.category}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{l.masterProduct.is_loose ? "Loose" : "Packaged"}</Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {l.ratePerKg == null && l.price == null ? (
                            <span className="text-xs text-muted-foreground">Not set</span>
                          ) : (
                            priceLabel(l)
                          )}
                        </TableCell>
                        <TableCell>
                          {l.stock ? (
                            <div className="flex items-center gap-2">
                              <span className="text-sm tabular-nums">
                                {l.stock.stockQuantity} {l.masterProduct.unit}
                              </span>
                              {tone === "out" && <Badge variant="destructive">Out</Badge>}
                              {tone === "low" && (
                                <Badge variant="outline" className="border-amber-500/40 text-amber-600">
                                  Low
                                </Badge>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Not stocked</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <label className="flex items-center gap-2 text-xs">
                            <Checkbox
                              checked={l.isEnabled}
                              disabled={!canWrite || togglingId === l.id}
                              onCheckedChange={(v) => void toggle(l, v === true)}
                            />
                            {l.isEnabled ? "Shown" : "Hidden"}
                          </label>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={!canWrite}
                              onClick={() => openEdit(l)}
                              aria-label="Edit listing"
                            >
                              <Pencil />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={!canWrite}
                              onClick={() => void remove(l)}
                              aria-label="Remove listing"
                              className="text-destructive"
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              Showing {start}–{end} of {total}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="text-xs">
                Page {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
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
                <div className="max-h-52 overflow-auto rounded-md border">
                  {masters.length === 0 ? (
                    <p className="px-3 py-6 text-center text-sm text-muted-foreground">No matching products</p>
                  ) : (
                    masters.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMasterId(m.id)}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 border-b px-3 py-2 text-left text-sm last:border-0 hover:bg-muted/50",
                          masterId === m.id && "bg-muted",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{m.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {m.category} · {m.is_loose ? "Loose" : "Packaged"} · {m.unit}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {m.is_loose
                            ? m.ratePerKg != null
                              ? `₹${money(m.ratePerKg)}/kg`
                              : "₹—"
                            : m.basePrice != null
                              ? `₹${money(m.basePrice)}`
                              : "₹—"}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {selectedMaster && (
              <div className="rounded-md border bg-muted/40 p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium">{selectedMaster.name}</div>
                  <Badge variant="outline">{selectedMaster.is_loose ? "Loose" : "Packaged"}</Badge>
                </div>
                <div className="text-xs text-muted-foreground">
                  {selectedMaster.category} · {selectedMaster.unit}
                  {!editing &&
                    ` · offline ${
                      selectedMaster.is_loose
                        ? selectedMaster.ratePerKg != null
                          ? `₹${money(selectedMaster.ratePerKg)}/kg`
                          : "not set"
                        : selectedMaster.basePrice != null
                          ? `₹${money(selectedMaster.basePrice)}`
                          : "not set"
                    }`}
                </div>
                {editing?.stock && (
                  <div className="mt-2 text-xs">
                    Storefront stock:{" "}
                    <span className="font-medium tabular-nums">
                      {editing.stock.stockQuantity} {editing.masterProduct.unit}
                    </span>{" "}
                    <span className="text-muted-foreground">(read-only here)</span>
                  </div>
                )}
              </div>
            )}

            {selectedMaster && (
              <div className="space-y-1.5">
                {selectedMaster.is_loose ? (
                  <>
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
                  </>
                ) : (
                  <>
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
                  </>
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
              <Checkbox checked={isEnabled} onCheckedChange={(v) => setIsEnabled(v === true)} />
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
    </div>
  );
}
