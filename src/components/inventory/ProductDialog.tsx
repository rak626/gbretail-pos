"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Package } from "lucide-react";
import type { ShopProductForm } from "./types";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  name: string;
  category: string;
  unit: string;
  isLoose: boolean;
  editing: boolean;
  form: ShopProductForm;
  setForm: React.Dispatch<React.SetStateAction<ShopProductForm>>;
  formError: string;
  saving: boolean;
  offline: boolean;
  offlineReason?: string;
  onSave: () => void;
};

export default function ProductDialog({ open, onOpenChange, name, category, unit, isLoose, editing, form, setForm, formError, saving, offline, offlineReason, onSave }: Props) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onOpenChange(false)}>
      <DialogContent className="sm:max-w-[480px] p-0 gap-0 overflow-hidden max-h-[calc(100%-3rem)] flex flex-col">
        <DialogHeader className="p-5 pb-3 shrink-0">
          <DialogTitle className="text-[17px] flex items-center gap-2">
            <Package className="w-4 h-4 text-primary" /> {editing ? "Edit product" : "Enable product"}
          </DialogTitle>
        </DialogHeader>
        <div className="px-5 pb-5 space-y-3 overflow-auto">
          <div className="rounded-lg bg-muted/40 border px-2.5 py-2 text-[13px]">
            <div className="font-semibold leading-tight">{name}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">{category} • {unit || "pcs"} • {isLoose ? "Loose" : "Packaged"}</div>
          </div>

          {isLoose ? (
            <div className="space-y-1.5">
              <Label className="text-[13px]">Rate per kg (₹)</Label>
              <Input type="number" value={form.ratePerKg} onChange={(e) => setForm((s) => ({ ...s, ratePerKg: e.target.value }))} placeholder="e.g., 48" className="h-10 text-sm" autoFocus />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label className="text-[13px]">Selling price (₹)</Label>
              <Input type="number" value={form.shopPrice} onChange={(e) => setForm((s) => ({ ...s, shopPrice: e.target.value }))} placeholder="e.g., 28" className="h-10 text-sm" autoFocus />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-[13px]">Buy price (₹)</Label>
              <Input type="number" value={form.costPrice} onChange={(e) => setForm((s) => ({ ...s, costPrice: e.target.value }))} className="h-10 text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[13px]">Low-stock threshold</Label>
              <Input type="number" value={form.lowStockThreshold} onChange={(e) => setForm((s) => ({ ...s, lowStockThreshold: e.target.value }))} className="h-10 text-sm" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-[13px]">Barcode</Label>
            <Input value={form.shopBarcode} onChange={(e) => setForm((s) => ({ ...s, shopBarcode: e.target.value }))} placeholder="8901…" className="h-10 font-mono text-[13px]" />
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <Checkbox id="shop_is_online" checked={form.isOnline} onCheckedChange={(checked) => setForm((s) => ({ ...s, isOnline: checked === true }))} />
              <Label htmlFor="shop_is_online" className="text-[13px] font-medium cursor-pointer">Online store</Label>
            </div>
            {form.isOnline && (
              <Input type="number" value={form.onlinePrice} onChange={(e) => setForm((s) => ({ ...s, onlinePrice: e.target.value }))} placeholder="Online price ₹" className="h-9 text-sm max-w-[160px]" />
            )}
          </div>

          {formError && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-2.5 py-1.5 text-[13px] font-medium text-destructive">{formError}</div>
          )}
        </div>
        <DialogFooter className="p-4 gap-3 sm:justify-end border-t shrink-0">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving} className="h-11 px-6 min-w-[110px] text-sm">Cancel</Button>
          <Button onClick={onSave} disabled={saving || offline} title={offline ? offlineReason : undefined} className="h-11 px-6 min-w-[150px] text-sm">
            {saving ? "Saving…" : editing ? "Save changes" : "Enable product"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
