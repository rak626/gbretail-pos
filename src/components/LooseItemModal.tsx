"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useCartStore } from "@/store/cartStore";
import { removeItemWithUndo } from "@/lib/cartActions";
import { formatINR, calculatePriceFromWeight, calculateWeightFromPrice } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

const FIXED_WEIGHT_CHIPS = [100, 200, 250, 500, 1000, 2000];
const FIXED_PRICE_CHIPS = [10, 20, 50, 100];

export default function LooseItemModal() {
  const { looseProduct, looseItemModalOpen, editingLooseIndex, closeLooseModal, addItem, updateWeight, items } = useCartStore();
  const [kg, setKg] = useState("");
  const [gram, setGram] = useState("");
  const [price, setPrice] = useState("");
  const kgRef = useRef<HTMLInputElement>(null);
  const gramRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);

  const isEditMode = editingLooseIndex !== null && editingLooseIndex !== undefined;
  const totalGrams = (parseInt(kg) || 0) * 1000 + (parseInt(gram) || 0);

  // Prefill when entering edit mode, clear when entering add mode
  useEffect(() => {
    if (!looseItemModalOpen || !looseProduct) {
      setKg("");
      setGram("");
      setPrice("");
      return;
    }
    if (isEditMode && items[editingLooseIndex!]) {
      const it = items[editingLooseIndex!]!;
      const grams = it.weight ? Math.round(it.weight * 1000) : 0;
      const p = it.lineTotal || 0;
      if (grams > 0) {
        splitGrams(grams);
        setPrice(String(p.toFixed(2)));
      } else {
        setKg("");
        setGram("");
        setPrice("");
      }
    } else {
      setKg("");
      setGram("");
      setPrice("");
    }
  }, [looseItemModalOpen, looseProduct, isEditMode, editingLooseIndex, items]);

  // Keyboard devices land in the Kilos field on open; touch devices skip
  // focus so no on-screen keyboard pops over the preset chips.
  useEffect(() => {
    if (!looseItemModalOpen) return;
    if (typeof window.matchMedia !== "function" || !window.matchMedia("(pointer: fine)").matches) return;
    kgRef.current?.focus();
    kgRef.current?.select();
  }, [looseItemModalOpen]);

  if (!looseProduct) return null;

  const rate = looseProduct.price || looseProduct.rate_per_kg || 0;

  /** Split total grams into kg + gram fields (gram always 0–999). */
  function splitGrams(total: number) {
    if (!total || total <= 0) {
      setKg("");
      setGram("");
      return;
    }
    const k = Math.floor(total / 1000);
    const g = Math.round(total % 1000);
    setKg(k > 0 ? String(k) : "");
    setGram(String(g));
  }

  function syncPriceFromTotal(total: number) {
    if (total > 0) setPrice(String(calculatePriceFromWeight(total, rate)));
    else setPrice("");
  }

  const weightChips = Array.from(new Set([...FIXED_WEIGHT_CHIPS, ...(looseProduct.preset_weights || [])])).sort((a, b) => a - b);
  const priceChips = Array.from(new Set([...FIXED_PRICE_CHIPS, ...(looseProduct.preset_prices || [])])).sort((a, b) => a - b);

  const handlePresetWeight = (grams: number) => {
    splitGrams(grams);
    syncPriceFromTotal(grams);
  };

  const handlePresetPrice = (priceVal: number) => {
    const weight = calculateWeightFromPrice(priceVal, rate);
    setPrice(String(priceVal));
    splitGrams(Math.round(weight * 1000));
  };

  const onlyDigits = (v: string) => v.replace(/\D/g, "");

  const handleKgChange = (val: string) => {
    const clean = onlyDigits(val).slice(0, 4);
    const total = (parseInt(clean) || 0) * 1000 + (parseInt(gram) || 0);
    setKg(clean);
    syncPriceFromTotal(total);
  };

  const handleGramChange = (val: string) => {
    // Gram is always max 3 digits (0–999); kilos go in the kg box
    const clean = onlyDigits(val).slice(0, 3);
    const total = (parseInt(kg) || 0) * 1000 + (parseInt(clean) || 0);
    setGram(clean);
    syncPriceFromTotal(total);
  };

  const handlePriceChange = (val: string) => {
    const priceVal = parseFloat(val);
    if (!isNaN(priceVal) && priceVal > 0) {
      const weight = calculateWeightFromPrice(priceVal, rate);
      setPrice(val);
      splitGrams(Math.round(weight * 1000));
    } else {
      setPrice(val);
      setKg("");
      setGram("");
    }
  };

  const handleAddToCart = () => {
    const weight = totalGrams;
    const totalPrice = parseFloat(price);
    if (weight > 0 && totalPrice > 0) {
      // Bill rate × weight (rounded to paise), not the typed target amount:
      // deriving grams from a target price rounds to whole grams, so the two
      // can differ by a few paise and the backend rejects any lineTotal drift.
      const weightKg = weight / 1000;
      const lineTotal = parseFloat((rate * weightKg).toFixed(2));
      if (isEditMode && editingLooseIndex !== null) {
        updateWeight(editingLooseIndex, weightKg);
      } else {
        addItem({
          productId: looseProduct.id,
          name: looseProduct.name,
          price: rate,
          unit: "kg",
          quantity: 0,
          weight: weightKg,
          lineTotal,
          isCustom: false,
          is_loose: true,
          category: looseProduct.category,
          preset_weights: looseProduct.preset_weights,
          preset_prices: looseProduct.preset_prices,
          costPrice: (looseProduct as any).costPrice ?? 0,
        });
      }
      setKg("");
      setGram("");
      setPrice("");
      closeLooseModal();
    }
  };

  const handleRemoveItem = () => {
    if (editingLooseIndex === null || editingLooseIndex === undefined) return;
    removeItemWithUndo(editingLooseIndex);
    closeLooseModal();
  };

  /**
   * Keyboard driving for this modal (touch/click paths unchanged):
   * Enter advances kg → grams → amount → confirm; Ctrl+Enter confirms from
   * anywhere; digits pick presets (1–6 weight, Shift+1–4 rupee) when focus is
   * not in a text field; arrows move across chips; Delete removes (edit mode).
   */
  const handleModalKeyDown = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    const inInput = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleAddToCart();
      return;
    }
    if (inInput) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (target.id === "loose-kg") {
        gramRef.current?.focus();
        gramRef.current?.select();
      } else if (target.id === "loose-gram") {
        priceRef.current?.focus();
        priceRef.current?.select();
      } else {
        handleAddToCart();
      }
      return;
    }
    if (e.key === "Delete" && isEditMode) {
      e.preventDefault();
      handleRemoveItem();
      return;
    }
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const idx = Number(digit[1]) - 1;
      const group = e.shiftKey ? "price" : "weight";
      const chips = group === "price" ? priceChips : weightChips;
      const val = chips[idx];
      if (val == null) return;
      e.preventDefault();
      if (group === "price") handlePresetPrice(val);
      else handlePresetWeight(val);
      e.currentTarget.querySelectorAll<HTMLElement>(`[data-chip="${group}"]`)[idx]?.focus();
      return;
    }
    const chipEl = target.closest<HTMLElement>("[data-chip]");
    if (!chipEl || !e.key.startsWith("Arrow")) return;
    const group = chipEl.dataset.chip;
    if (group !== "weight" && group !== "price") return;
    const list = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(`[data-chip="${group}"]`));
    const idx = list.indexOf(chipEl);
    if (idx === -1 || list.length === 0) return;
    e.preventDefault();
    if (e.key === "ArrowRight") list[(idx + 1) % list.length]?.focus();
    else if (e.key === "ArrowLeft") list[(idx - 1 + list.length) % list.length]?.focus();
    else if (e.key === "ArrowDown" && group === "weight")
      e.currentTarget.querySelectorAll<HTMLElement>('[data-chip="price"]')[Math.min(idx, priceChips.length - 1)]?.focus();
    else if (e.key === "ArrowUp" && group === "price")
      e.currentTarget.querySelectorAll<HTMLElement>('[data-chip="weight"]')[Math.min(idx, weightChips.length - 1)]?.focus();
  };

  const isUpdateDisabled = totalGrams <= 0 || !price || parseFloat(price) <= 0;

  const selectedGrams = totalGrams;
  const selectedPriceVal = parseFloat(price) || 0;

  return (
    <Dialog open={looseItemModalOpen} onOpenChange={(o) => !o && closeLooseModal()}>
      <DialogContent onKeyDown={handleModalKeyDown} className="sm:max-w-[600px] p-0 gap-0 overflow-hidden max-h-[90vh] overflow-y-auto">
        <DialogHeader className="p-5 pb-3">
          <DialogTitle className="text-[17px] pr-6 leading-tight flex items-center gap-2">
            {looseProduct.name}
            {isEditMode && <Badge variant="secondary" className="text-[11px]">Editing</Badge>}
          </DialogTitle>
          <DialogDescription className="text-[13px]">Rate: <span className="font-bold text-primary">{formatINR(rate)}/kg</span> {isEditMode && "• Tap a chip or type to adjust"}</DialogDescription>
        </DialogHeader>
        <div className="px-5 pb-6 space-y-4">
          <div className="space-y-2">
            <Label className="text-[13px] font-semibold">Preset Weight</Label>
            <div className="flex flex-wrap gap-2">
              {weightChips.map((w) => {
                const active = selectedGrams === w;
                return (
                  <Button
                    key={w}
                    data-chip="weight"
                    aria-pressed={active}
                    variant={active ? "default" : "outline"}
                    size="sm"
                    onClick={() => handlePresetWeight(w)}
                    className={`rounded-full h-9 text-[13px] px-4 touch-manipulation ${active ? "ring-2 ring-primary/20" : ""}`}
                  >
                    {w >= 1000 ? `${w / 1000} kg` : `${w}g`}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-[13px] font-semibold">Preset Rupee</Label>
            <div className="flex flex-wrap gap-2">
              {priceChips.map((p) => {
                const active = selectedPriceVal === p;
                return (
                  <Button
                    key={p}
                    data-chip="price"
                    aria-pressed={active}
                    variant={active ? "default" : "outline"}
                    size="sm"
                    onClick={() => handlePresetPrice(p)}
                    className={`rounded-full h-9 text-[13px] px-4 touch-manipulation ${active ? "bg-primary hover:bg-primary/90 text-primary-foreground" : "bg-blue-50 hover:bg-blue-100 border-blue-100 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300"}`}
                  >
                    {formatINR(p)}
                  </Button>
                );
              })}
            </div>
          </div>

          <Separator />

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="loose-kg" className="text-[13px]">Kilos (kg)</Label>
                <Input ref={kgRef} id="loose-kg" type="text" inputMode="numeric" value={kg} onChange={(e) => handleKgChange(e.target.value)} placeholder="0" className="h-11 text-[15px] font-semibold" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="loose-gram" className="text-[13px]">Grams (g, max 999)</Label>
                <Input ref={gramRef} id="loose-gram" type="text" inputMode="numeric" maxLength={3} value={gram} onChange={(e) => handleGramChange(e.target.value)} placeholder="0" className="h-11 text-[15px] font-semibold" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="loose-price" className="text-[13px]">Target Amount (₹) — auto-converts to weight</Label>
              <Input ref={priceRef} id="loose-price" type="number" inputMode="decimal" value={price} onChange={(e) => handlePriceChange(e.target.value)} placeholder="e.g. 50" className="h-11 text-[15px] font-semibold" />
            </div>
            <div className="bg-primary/5 rounded-lg p-3 text-center border space-y-1">
              <div className="text-sm font-bold">
                {totalGrams > 0 ? `${(totalGrams / 1000).toFixed(3)} kg` : "0 kg"} • {totalGrams > 0 ? `${totalGrams} g` : "0 g"}
              </div>
              <div className="text-lg font-black text-primary">{formatINR(parseFloat(price || "0"))}</div>
              <div className="text-xs text-muted-foreground">@ {formatINR(rate)}/kg</div>
            </div>
          </div>
        </div>
        <DialogFooter className="p-4 gap-3 sm:justify-end">
          {isEditMode && (
            <Button
              variant="ghost"
              onClick={handleRemoveItem}
              className="mr-auto h-11 px-4 text-sm text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              Remove item
            </Button>
          )}
          <Button variant="outline" onClick={closeLooseModal} className="h-11 px-6 min-w-[110px] text-sm">Cancel</Button>
          <Button onClick={handleAddToCart} disabled={isUpdateDisabled} className="h-11 px-6 min-w-[180px] text-sm">
            {isEditMode ? `UPDATE — ${formatINR(parseFloat(price || "0"))}` : `ADD TO CART — ${formatINR(parseFloat(price || "0"))}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
