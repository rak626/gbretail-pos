"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { formatINR } from "@/lib/utils";
import { Plus } from "lucide-react";
import type { MasterProduct } from "@/types";

type Props = {
  products: MasterProduct[];
  enabledIds: Set<string>;
  offline: boolean;
  offlineReason?: string;
  onEnable: (mp: MasterProduct) => void;
};

export default function AddProductsTable({ products, enabledIds, offline, offlineReason, onEnable }: Props) {
  return (
    <Table>
      <TableHeader className="sticky top-0 bg-card z-10 shadow-sm">
        <TableRow className="hover:bg-transparent border-b h-12">
          <TableHead className="text-[13px] font-semibold px-4 min-w-[220px]">Product</TableHead>
          <TableHead className="text-[13px] font-semibold">Category</TableHead>
          <TableHead className="text-[13px] font-semibold">Price</TableHead>
          <TableHead className="text-[13px] font-semibold text-right px-4">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {products.map((mp) => {
          const enabled = enabledIds.has(mp.id);
          return (
            <TableRow key={mp.id} className="h-[60px]">
              <TableCell className="py-3 px-4 max-w-[320px]">
                <div className="font-semibold text-sm leading-tight line-clamp-1">{mp.name}</div>
                <div className="flex items-center gap-1.5 mt-1">
                  <Badge variant="secondary" className="text-[11px] h-5 px-1.5">{mp.is_loose ? "Loose /kg" : mp.unit || "pcs"}</Badge>
                  {mp.brand && <span className="text-[11px] text-muted-foreground">{mp.brand}</span>}
                </div>
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">{mp.category}</TableCell>
              <TableCell className="text-sm font-semibold tabular-nums">
                {mp.is_loose ? `${formatINR(mp.ratePerKg ?? mp.basePrice ?? 0)}/kg` : formatINR(mp.basePrice ?? 0)}
              </TableCell>
              <TableCell className="text-right px-4">
                <Button size="sm" onClick={() => onEnable(mp)} disabled={enabled || offline} title={offline ? offlineReason : enabled ? undefined : "Enable at this shop"}>
                  <Plus className="w-4 h-4" /> {enabled ? "Added" : "Enable"}
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
