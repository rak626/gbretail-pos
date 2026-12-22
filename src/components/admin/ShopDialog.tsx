"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ErrorMessage } from "@/components/ui/error-message";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editingId: string | null;
  name: string;
  setName: (v: string) => void;
  address: string;
  setAddress: (v: string) => void;
  gstEnabled?: boolean;
  setGstEnabled?: (v: boolean) => void;
  gstRate?: string;
  setGstRate?: (v: string) => void;
  error: string;
  saving: boolean;
  offline: boolean;
  offlineReason?: string;
  onSave: () => void;
};

export default function ShopDialog({ open, onOpenChange, editingId, name, setName, address, setAddress, gstEnabled, setGstEnabled, gstRate, setGstRate, error, saving, offline, offlineReason, onSave }: Props) {
  const isEdit = !!editingId;
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onOpenChange(false)}>
      <DialogContent className="sm:max-w-[440px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="p-5 pb-3">
          <DialogTitle className="text-[15px]">{isEdit ? "Rename shop" : "Add shop"}</DialogTitle>
        </DialogHeader>
        <form
          className="px-5 pb-5 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <div className="space-y-1.5">
            <Label className="text-[13px]">Shop name *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Main Shop" className="h-10 text-sm" autoFocus maxLength={100} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[13px]">Address</Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Main Bazaar" className="h-10 text-sm" maxLength={500} />
          </div>
          {setGstEnabled && setGstRate && (
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-[13px] font-medium shrink-0">
                <input type="checkbox" checked={!!gstEnabled} onChange={(e) => setGstEnabled(e.target.checked)} className="h-4 w-4 accent-primary" />
                GST enabled
              </label>
              <div className="flex items-center gap-2 flex-1">
                <Label className="text-[13px]">Rate %</Label>
                <Input type="number" step="0.01" min="0" max="28" value={gstRate ?? ""} onChange={(e) => setGstRate(e.target.value)} placeholder="e.g. 5" disabled={!gstEnabled} className="h-10 text-sm" />
              </div>
            </div>
          )}
          <ErrorMessage message={error} className="text-[13px]" />
          <DialogFooter className="p-0 pt-1 gap-3 sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving} className="h-10 px-5">
              Cancel
            </Button>
            <Button type="submit" disabled={saving || offline} title={offline ? offlineReason : undefined} className="h-10 px-5 min-w-[130px]">
              {saving ? (isEdit ? "Saving…" : "Adding…") : isEdit ? "Save changes" : "Add shop"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
