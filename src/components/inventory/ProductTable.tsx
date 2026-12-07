"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { formatINR, cn } from "@/lib/utils";
import { isLowStock, isOutOfStock, lowStockThresholdOf, marginPctOf, marginOf, stockStatusOf, daysUntilExpiry } from "@/lib/stock";
import { Check, Copy, Minus, PackagePlus, Pencil, Plus, Trash2, ToggleRight, ToggleLeft } from "lucide-react";
import { useState } from "react";
import type { ShopProductView } from "@/types";
import type { InventoryCapabilities } from "./types";

type Props = {
  products: ShopProductView[];
  capabilities: InventoryCapabilities;
  offline: boolean;
  offlineReason?: string;
  onAdjust: (p: ShopProductView, delta: number) => void;
  onRestock: (p: ShopProductView) => void;
  onEdit: (p: ShopProductView) => void;
  onDelete: (p: ShopProductView) => void;
  onToggleEnable: (p: ShopProductView, enable: boolean) => void;
};

/** Loose rows bill from the shop per-kg rate, then the master rate. */
function looseRateOf(p: ShopProductView) {
  return p.shopRatePerKg ?? p.masterProduct.ratePerKg ?? p.basePrice;
}

/** Price-like projection so stock helpers can compute margin without casts. */
function priceLike(p: ShopProductView) {
  return {
    is_loose: p.is_loose,
    price: p.shopPrice ?? p.basePrice,
    rate_per_kg: looseRateOf(p),
    costPrice: p.costPrice,
  };
}

function BarcodeCell({ barcode }: { barcode?: string | null }) {
  const [copied, setCopied] = useState(false);
  if (!barcode) return <span className="text-muted-foreground">—</span>;
  return (
    <button
      className="group inline-flex items-center gap-1.5 font-mono text-[13px] text-muted-foreground hover:text-foreground max-w-[150px]"
      title={`Barcode ${barcode} — click to copy`}
      onClick={() => {
        void navigator.clipboard?.writeText(barcode).then(
          () => { setCopied(true); setTimeout(() => setCopied(false), 1200); },
          () => {}
        );
      }}
    >
      <span className="truncate">{barcode}</span>
      {copied ? <Check className="w-3.5 h-3.5 text-primary shrink-0" /> : <Copy className="w-3.5 h-3.5 opacity-0 group-hover:opacity-60 shrink-0" />}
    </button>
  );
}

export default function ProductTable({ products, capabilities, offline, offlineReason, onAdjust, onRestock, onEdit, onDelete, onToggleEnable }: Props) {
  const { manage, adjustStock: canAdjust, enable: canEnable } = capabilities;

  return (
    <Table>
      <TableHeader className="sticky top-0 bg-card z-10 shadow-sm">
        <TableRow className="hover:bg-transparent border-b h-12">
          <TableHead className="text-[13px] font-semibold px-4 min-w-[220px]">Product</TableHead>
          <TableHead className="text-[13px] font-semibold whitespace-nowrap">Price</TableHead>
          <TableHead className="text-[13px] font-semibold text-center min-w-[190px]">Stock</TableHead>
          <TableHead className="text-[13px] font-semibold hidden xl:table-cell">Barcode</TableHead>
          {canEnable && <TableHead className="text-[13px] font-semibold text-center w-16">Enabled</TableHead>}
          {manage && <TableHead className="text-[13px] font-semibold text-right px-4">Actions</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {products.map((p) => {
          const stock = p.stockQuantity ?? 0;
          const unit = p.unit || "pcs";
          const threshold = lowStockThresholdOf(p);
          const isLow = isLowStock(p);
          const isOut = isOutOfStock(p);
          const status = stockStatusOf(p);
          const margin = marginOf(priceLike(p));
          const marginPct = marginPctOf(priceLike(p));
          const healthPct = threshold > 0 ? Math.min(100, Math.max(4, (stock / (threshold * 3)) * 100)) : stock > 0 ? 100 : 0;
          const isEnabled = p.isEnabled;
          const daysToExpiry = p.nearestExpiry ? daysUntilExpiry(p.nearestExpiry) : null;
          return (
            <TableRow key={p.id} className={cn("h-[68px]", isOut && "bg-destructive/[0.04]", !isEnabled && "bg-muted/30", p.expiryStatus === "expired" && "bg-destructive/[0.03]")}>
              <TableCell className="py-3 px-4 max-w-[320px]">
                {manage ? (
                  <button className="font-semibold text-sm leading-tight line-clamp-1 text-left hover:text-primary hover:underline underline-offset-2" onClick={() => onEdit(p)} title={`Edit ${p.name}`}>
                    {p.name}
                  </button>
                ) : (
                  <span className="font-semibold text-sm leading-tight line-clamp-1">{p.name}</span>
                )}
                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                  <span className={cn("w-2 h-2 rounded-full shrink-0", status === "out" ? "bg-destructive" : status === "low" ? "bg-amber-500" : "bg-emerald-500")} title={status === "out" ? "Out of stock" : status === "low" ? `Low — ${stock} ${unit} left` : "In stock"} />
                  <span className="text-xs text-muted-foreground">{p.category} • {unit}</span>
                  {p.is_loose && <Badge variant="secondary" className="text-[11px] h-5 px-1.5">Loose /kg</Badge>}
                  {!isEnabled && <Badge variant="outline" className="text-[11px] h-5 px-1.5 border-muted">Disabled</Badge>}
                  {p.expiryStatus === "expired" && <Badge variant="destructive" className="text-[10px] h-5 px-1.5">Expired</Badge>}
                  {p.expiryStatus === "expiring" && <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-amber-300 text-amber-900">Expiring {daysToExpiry != null ? `in ${daysToExpiry}d` : "soon"}</Badge>}
                  <span className="text-[11px] font-mono text-muted-foreground xl:hidden">{p.barcode ? `• ${p.barcode.slice(0, 8)}…` : ""}</span>
                </div>
              </TableCell>
              <TableCell className="whitespace-nowrap align-top py-3">
                <div className="text-sm font-bold tabular-nums">
                  {p.is_loose ? `${formatINR(looseRateOf(p) ?? 0)}/kg` : formatINR(p.shopPrice ?? p.basePrice ?? 0)}
                </div>
                {manage ? (
                  <div className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                    buy {formatINR(p.costPrice ?? 0, { compact: true })} •{" "}
                    <span className={cn("font-medium", margin < 0 ? "text-destructive" : "text-emerald-600 dark:text-emerald-400")}>
                      +{formatINR(margin, { compact: true })}{marginPct != null ? ` (${marginPct.toFixed(0)}%)` : ""}
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-muted-foreground">{p.is_loose ? "per kg" : unit}</div>
                )}
              </TableCell>
              <TableCell className="text-center align-top py-3">
                <div className="flex items-center justify-center gap-1.5">
                  {canAdjust && (
                    <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => onAdjust(p, -1)} disabled={!isEnabled || stock <= 0 || offline} title={offline ? offlineReason : "Stock −1"}>
                      <Minus className="w-4 h-4" />
                    </Button>
                  )}
                  {manage ? (
                    <button
                      onClick={() => onRestock(p)}
                      disabled={!isEnabled || offline}
                      title={offline ? offlineReason : !isEnabled ? "Enable product first" : `Restock ${p.name}`}
                      className={cn(
                        "min-w-[64px] h-9 px-2 rounded-md border font-mono text-sm font-bold tabular-nums transition-colors",
                        isOut ? "bg-destructive/10 border-destructive/30 text-destructive hover:bg-destructive/15"
                          : isLow ? "bg-amber-100 border-amber-300 text-amber-900 hover:bg-amber-200/70 dark:bg-amber-900/30 dark:border-amber-700 dark:text-amber-200"
                          : "bg-muted/40 border-border hover:border-primary/40 hover:text-primary"
                      )}
                    >
                      {stock}
                    </button>
                  ) : (
                    <span className={cn(
                      "min-w-[64px] h-9 px-2 inline-flex items-center justify-center rounded-md border font-mono text-sm font-bold tabular-nums",
                      isOut ? "bg-destructive/10 border-destructive/30 text-destructive"
                        : isLow ? "bg-amber-100 border-amber-300 text-amber-900 dark:bg-amber-900/30 dark:border-amber-700 dark:text-amber-200"
                        : "bg-muted/40 border-border"
                    )}>{stock}</span>
                  )}
                  {canAdjust && (
                    <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => onAdjust(p, 1)} disabled={!isEnabled || offline} title={offline ? offlineReason : "Stock +1"}>
                      <Plus className="w-4 h-4" />
                    </Button>
                  )}
                </div>
                <div className="mt-1.5 w-[132px] mx-auto">
                  <div className="h-1 rounded-full bg-muted overflow-hidden">
                    <div className={cn("h-full rounded-full", isOut ? "bg-destructive" : isLow ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${healthPct}%` }} />
                  </div>
                  <div className={cn("text-[11px] mt-0.5 tabular-nums", isOut ? "text-destructive font-semibold" : isLow ? "text-amber-700 dark:text-amber-300 font-semibold" : "text-muted-foreground")}>
                    {isOut ? "Out of stock" : isLow ? `Low • ${stock} ${unit} left` : `warn ≤ ${threshold}`}
                  </div>
                </div>
              </TableCell>
              <TableCell className="hidden xl:table-cell">
                <BarcodeCell barcode={p.shopBarcode ?? p.barcode} />
              </TableCell>
              {canEnable && (
                <TableCell className="text-center align-top py-3">
                  <Button
                    variant={isEnabled ? "default" : "outline"}
                    size="icon-sm"
                    onClick={() => onToggleEnable(p, !isEnabled)}
                    disabled={offline}
                    title={offline ? offlineReason : isEnabled ? "Disable at this shop" : "Enable at this shop"}
                    className="h-8 w-8"
                  >
                    {isEnabled ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                  </Button>
                </TableCell>
              )}
              {manage && (
                <TableCell className="text-right px-4 align-middle">
                  <div className="flex justify-end gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 bg-primary/5 border-primary/20 text-primary hover:bg-primary hover:text-primary-foreground"
                      onClick={() => onRestock(p)}
                      disabled={!isEnabled || offline}
                      title={offline ? offlineReason : !isEnabled ? "Enable product first" : "Restock"}
                    >
                      <PackagePlus className="w-4 h-4" /> <span className="hidden 2xl:inline">Restock</span>
                    </Button>
                    <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => onEdit(p)} disabled={!isEnabled || offline} title={offline ? offlineReason : !isEnabled ? "Enable product first" : "Edit"}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-9 w-9 text-destructive hover:bg-destructive/10" onClick={() => onDelete(p)} disabled={offline} title={offline ? offlineReason : "Remove from this shop"}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
