"use client";

import { memo, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatINR, formatLooseQty, getPerUnitText } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CartItem } from "@/types";

interface BillLineProps {
  item: CartItem;
  index: number;
  onUpdateQty: (idx: number, qty: number) => void;
  onLooseEdit: (idx: number) => void;
  onRemove: (idx: number) => void;
  /** Pickup-settlement mode: snapshot prices, qty/weight/remove locked. */
  readOnly?: boolean;
  /** Briefly tint the row after a scan/add. */
  flash?: boolean;
}

/**
 * One dense bill line: name + total, then rate, stepper and remove.
 * Memoized so a qty change re-renders only the affected row.
 */
export const BillLine = memo(function BillLine({
  item,
  index,
  onUpdateQty,
  onLooseEdit,
  onRemove,
  readOnly = false,
  flash = false,
}: BillLineProps) {
  const isLoose = !!item.is_loose || (!!item.weight && item.weight > 0);
  const isCustom = !!item.isCustom;
  const qty = item.quantity || 0;
  const [editingQty, setEditingQty] = useState(false);
  const [qtyDraft, setQtyDraft] = useState("");

  const startQtyEdit = () => {
    if (readOnly || isLoose || isCustom) return;
    setQtyDraft(String(qty));
    setEditingQty(true);
  };

  const commitQty = () => {
    const next = Number.parseInt(qtyDraft, 10);
    if (Number.isFinite(next)) onUpdateQty(index, next);
    setEditingQty(false);
  };

  const decrease = () => {
    if (isLoose && !isCustom) {
      onLooseEdit(index);
      return;
    }
    if (qty <= 1) {
      onRemove(index);
      return;
    }
    onUpdateQty(index, qty - 1);
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 border-b border-border/60 px-3 py-2.5 last:border-b-0 hover:bg-muted/20",
        flash && "bill-line-flash"
      )}
    >
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1 line-clamp-2 text-body font-semibold leading-tight" title={item.name}>
          {item.name}
        </span>
        {isCustom && (
          <Badge variant="outline" className="h-4 shrink-0 rounded-control border-warning/40 bg-warning/10 px-1 text-[10px] text-warning-foreground">
            External
          </Badge>
        )}
        {isLoose && !isCustom && (
          <Badge variant="secondary" className="h-4 shrink-0 rounded-control px-1 text-[10px]">
            Loose
          </Badge>
        )}
        <span className="shrink-0 text-body font-bold tabular-nums">{formatINR(item.lineTotal)}</span>
      </div>

      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-meta text-muted-foreground tabular-nums">
          {formatINR(item.price)} <span aria-hidden>·</span> {getPerUnitText(item)}
        </span>

        {readOnly ? (
          <span
            className="flex h-control-dense min-w-12 items-center justify-center rounded-control bg-muted px-2 text-body font-bold tabular-nums"
            title="Frozen from online order"
          >
            {isLoose && !isCustom ? formatLooseQty(item.weight) : qty}
          </span>
        ) : isLoose && !isCustom ? (
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              className="h-control-dense w-control-dense rounded-control"
              onClick={() => onLooseEdit(index)}
              aria-label="Edit loose weight"
            >
              <Minus />
            </Button>
            <button
              type="button"
              onClick={() => onLooseEdit(index)}
              className="h-control-dense min-w-12 rounded-control border border-primary/20 bg-primary/10 px-1.5 text-meta font-bold tabular-nums text-primary hover:bg-primary/15"
              title="Tap to edit weight"
            >
              {formatLooseQty(item.weight)}
            </button>
            <Button
              size="icon-sm"
              className="h-control-dense w-control-dense rounded-control"
              onClick={() => onLooseEdit(index)}
              aria-label="Edit loose weight"
            >
              <Plus />
            </Button>
          </div>
        ) : isCustom ? (
          <Badge variant="outline" className="h-control-dense rounded-control px-2 text-meta">
            —
          </Badge>
        ) : (
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              className="h-control-dense w-control-dense rounded-control"
              onClick={decrease}
              aria-label="Decrease quantity"
            >
              <Minus />
            </Button>
            {editingQty ? (
              <input
                autoFocus
                type="number"
                inputMode="numeric"
                value={qtyDraft}
                onChange={(e) => setQtyDraft(e.target.value)}
                onBlur={commitQty}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitQty();
                  if (e.key === "Escape") setEditingQty(false);
                }}
                className="h-control-dense w-12 rounded-control border bg-background text-center text-body font-bold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Quantity"
              />
            ) : (
              <button
                type="button"
                onClick={startQtyEdit}
                className="h-control-dense min-w-9 rounded-control bg-muted px-1 text-body font-bold tabular-nums hover:bg-muted/70"
                title="Tap to type quantity"
              >
                {qty}
              </button>
            )}
            <Button
              size="icon-sm"
              className="h-control-dense w-control-dense rounded-control"
              onClick={() => onUpdateQty(index, qty + 1)}
              aria-label="Increase quantity"
            >
              <Plus />
            </Button>
          </div>
        )}

        {!readOnly && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="h-control-dense w-control-dense rounded-control text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onRemove(index)}
            aria-label={`Remove ${item.name}`}
          >
            <Trash2 />
          </Button>
        )}
      </div>
    </div>
  );
});
