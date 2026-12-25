"use client";

import { memo, useRef, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatINR, formatLooseQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CartItem } from "@/types";

/** Step for the loose-line stepper. Exact weights live in the weight modal. */
const LOOSE_STEP_KG = 0.1;

interface BillLineProps {
  item: CartItem;
  index: number;
  onUpdateQty: (idx: number, qty: number) => void;
  onUpdateWeight: (idx: number, weight: number) => void;
  onLooseEdit: (idx: number) => void;
  onRemove: (idx: number) => void;
  /** Pickup-settlement mode: snapshot prices, qty/weight/remove locked. */
  readOnly?: boolean;
  /** Briefly tint the row after a scan/add. */
  flash?: boolean;
  /** Keyboard-active line: value button joins the Tab order, row highlighted. */
  active?: boolean;
  /** Fired when focus enters this row (keyboard nav syncs the active line). */
  onActivate?: (index: number) => void;
}

/** Rate × quantity for every packed/loose line, qty 1 included. */
function metaFor(item: CartItem, isLoose: boolean, isCustom: boolean, qty: number): string {
  if (isCustom) return item.unit ? `per ${item.unit}` : "custom item";
  const rate = isLoose ? `${formatINR(item.price)}/kg` : formatINR(item.price);
  if (isLoose) return `${rate} × ${formatLooseQty(item.weight)}`;
  return `${rate} × ${qty}`;
}

/**
 * One bill line in two rows: name + line total, then meta + controls. The
 * stepper geometry is identical for packed and loose lines; custom lines
 * show only the remove button (no dead stepper).
 * Keyboard: roving tabindex — only the active line's value button is a Tab
 * stop; steppers/trash are reached with arrows within the row, and typing a
 * digit on the value button starts qty edit seeded with that digit.
 * Memoized so a qty change re-renders only the affected row.
 */
export const BillLine = memo(function BillLine({
  item,
  index,
  onUpdateQty,
  onUpdateWeight,
  onLooseEdit,
  onRemove,
  readOnly = false,
  flash = false,
  active = false,
  onActivate,
}: BillLineProps) {
  const isLoose = !!item.is_loose || (!!item.weight && item.weight > 0);
  const isCustom = !!item.isCustom;
  const qty = item.quantity || 1;
  const [editingQty, setEditingQty] = useState(false);
  const [qtyDraft, setQtyDraft] = useState("");
  // Digit-seeded edit: keep the caret after the digit instead of selecting all.
  const seededRef = useRef(false);
  const clusterRef = useRef<HTMLDivElement>(null);
  const valueRef = useRef<HTMLButtonElement>(null);

  const increase = () => {
    if (readOnly || isCustom) return;
    if (isLoose) {
      onUpdateWeight(index, Math.round(((item.weight ?? 0) + LOOSE_STEP_KG) * 1000) / 1000);
      return;
    }
    onUpdateQty(index, qty + 1);
  };

  const decrease = () => {
    if (readOnly || isCustom) return;
    if (isLoose) {
      const weight = item.weight ?? 0;
      // At the floor, let the weight modal decide (it can remove the line).
      if (weight <= LOOSE_STEP_KG) {
        onLooseEdit(index);
        return;
      }
      onUpdateWeight(index, Math.round((weight - LOOSE_STEP_KG) * 1000) / 1000);
      return;
    }
    if (qty <= 1) {
      onRemove(index);
      return;
    }
    onUpdateQty(index, qty - 1);
  };

  const startQtyEdit = () => {
    if (readOnly || isLoose || isCustom) return;
    setQtyDraft(String(qty));
    setEditingQty(true);
  };

  const closeQtyEdit = () => {
    setEditingQty(false);
    requestAnimationFrame(() => valueRef.current?.focus());
  };

  const commitQty = () => {
    // Fractional quantities are legal (custom lines can be "0.5"), so parse a
    // decimal instead of truncating it to 0 and deleting the line.
    const next = Number(qtyDraft);
    if (Number.isFinite(next)) {
      if (next <= 0) onRemove(index);
      else onUpdateQty(index, next);
    }
    closeQtyEdit();
  };

  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const target = e.target as HTMLElement;
    if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
    if (e.key === "=" || e.key === "+") {
      e.preventDefault();
      increase();
      return;
    }
    if (e.key === "-") {
      e.preventDefault();
      decrease();
      return;
    }
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const controls = Array.from(
      clusterRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])") ?? []
    );
    const current = controls.indexOf(document.activeElement as HTMLElement);
    if (current === -1) return;
    e.preventDefault();
    controls[current + (e.key === "ArrowRight" ? 1 : -1)]?.focus();
  };

  const value = isLoose ? formatLooseQty(item.weight) : String(qty);
  const meta = metaFor(item, isLoose, isCustom, qty);
  // At the floor the minus button removes the line — show a trash icon so
  // that is not a surprise (undo toast still applies).
  const willRemove = !isLoose && !isCustom && qty <= 1;

  return (
    <div
      data-bill-line
      data-active={active || undefined}
      tabIndex={-1}
      role="group"
      aria-label={item.name}
      onKeyDown={handleRowKeyDown}
      onFocus={onActivate ? () => onActivate(index) : undefined}
      className={cn(
        "flex flex-col gap-1 border-b border-border/60 px-3 py-1.5 last:border-b-0 hover:bg-muted/20 focus-within:bg-muted/20 [@media(max-height:768px)]:py-1",
        flash && "bill-line-flash",
        active && "bg-primary/5 ring-1 ring-inset ring-primary/30"
      )}
    >
      {/* Row 1: identity + amount */}
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="min-w-0 flex-1 line-clamp-2 text-body font-semibold leading-tight" title={item.name}>
          {item.name}
        </span>
        {isCustom && (
          <Badge
            variant="outline"
            className="mt-0.5 h-4 shrink-0 rounded-control border-warning/40 bg-warning/10 px-1 text-[10px] text-warning-foreground"
          >
            External
          </Badge>
        )}
        <span className="shrink-0 text-emphasis font-bold leading-snug tabular-nums">
          {formatINR(item.lineTotal)}
        </span>
      </div>

      {/* Row 2: explanation + controls, one geometry for every line type */}
      <div className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-meta text-muted-foreground tabular-nums" title={meta}>
          {meta}
        </span>

        {readOnly ? (
          <span
            className="flex h-11 w-[152px] shrink-0 items-center justify-center rounded-control bg-muted px-2 text-body font-bold tabular-nums"
            title="Frozen from online order"
          >
            {value}
          </span>
        ) : (
          <div ref={clusterRef} className="flex shrink-0 items-center gap-1.5">
            {!isCustom && (
            <div
              role="group"
              aria-label={`Quantity controls for ${item.name}`}
              className="grid w-[152px] grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-1"
            >
              <Button
                variant="outline"
                tabIndex={-1}
                className="h-11 w-11 rounded-control"
                onClick={decrease}
                disabled={isCustom}
                title={willRemove ? `Remove ${item.name}` : undefined}
                aria-label={`Decrease ${item.name}`}
              >
                <Minus />
              </Button>

              {editingQty ? (
                <input
                  autoFocus
                  type="number"
                  inputMode="decimal"
                  value={qtyDraft}
                  onChange={(e) => setQtyDraft(e.target.value)}
                  onFocus={(e) => {
                    if (seededRef.current) {
                      seededRef.current = false;
                      e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length);
                    } else {
                      e.currentTarget.select();
                    }
                  }}
                  onBlur={commitQty}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitQty();
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setQtyDraft(String(qty));
                      closeQtyEdit();
                    }
                  }}
                  className="h-11 min-w-0 rounded-control border bg-background text-center text-body font-bold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Quantity of ${item.name}`}
                />
              ) : (
                <button
                  ref={valueRef}
                  type="button"
                  data-bill-value
                  tabIndex={active ? 0 : -1}
                  onKeyDown={(e) => {
                    if (readOnly || isLoose || isCustom) return;
                    if (/^\d$/.test(e.key)) {
                      e.preventDefault();
                      seededRef.current = true;
                      setQtyDraft(e.key);
                      setEditingQty(true);
                    }
                  }}
                  onClick={() => (isLoose ? onLooseEdit(index) : startQtyEdit())}
                  disabled={isCustom}
                  className="h-11 min-w-0 truncate rounded-control border bg-background px-1 text-body font-bold tabular-nums hover:bg-muted/70 disabled:opacity-60"
                  title={isLoose ? "Edit weight" : isCustom ? "Custom item" : "Type quantity"}
                  aria-label={isLoose ? `Edit weight of ${item.name}` : `Edit quantity of ${item.name}`}
                >
                  {value}
                </button>
              )}

              <Button
                variant="outline"
                tabIndex={-1}
                className="h-11 w-11 rounded-control"
                onClick={increase}
                disabled={isCustom}
                aria-label={`Increase ${item.name}`}
              >
                <Plus />
              </Button>
            </div>
            )}

            {!isCustom && <span aria-hidden className="h-6 w-px shrink-0 bg-border/70" />}

            <Button
              variant="ghost"
              tabIndex={-1}
              className="h-11 w-11 rounded-control text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onClick={() => onRemove(index)}
              title="Remove item"
              aria-label={`Remove ${item.name}`}
            >
              <Trash2 />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
});
