"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOfflineBlock } from "@/hooks/useOfflineBlock";
import {
  fetchOnlineSettings,
  updateOnlineSettings,
  type OnlineSetting,
  type OnlineShopOption,
} from "@/lib/onlineApi";
import { isOnlineOwner } from "@/lib/roles";
import { errorMessage } from "@/lib/userFacingError";
import { useAuthStore } from "@/store/authStore";

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 rounded-md border p-3">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 rounded border-input"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

export default function OnlineSettingsPage() {
  const user = useAuthStore((s) => s.user);
  const canEdit = isOnlineOwner(user?.role) || user?.role === "SUPER_ADMIN";
  const { offline, block, reason } = useOfflineBlock();

  const [setting, setSetting] = useState<OnlineSetting | null>(null);
  const [shops, setShops] = useState<OnlineShopOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [isEnabled, setIsEnabled] = useState(true);
  const [defaultShopId, setDefaultShopId] = useState("");
  const [pickupEnabled, setPickupEnabled] = useState(true);
  const [deliveryEnabled, setDeliveryEnabled] = useState(true);
  const [codEnabled, setCodEnabled] = useState(true);
  const [upiEnabled, setUpiEnabled] = useState(true);
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [freeDeliveryAbove, setFreeDeliveryAbove] = useState("");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [onlineNote, setOnlineNote] = useState("");
  const [avgPrepMinutes, setAvgPrepMinutes] = useState("");

  const apply = useCallback((s: OnlineSetting) => {
    setSetting(s);
    setIsEnabled(s.isEnabled);
    setDefaultShopId(s.defaultShopId ?? "");
    setPickupEnabled(s.pickupEnabled);
    setDeliveryEnabled(s.deliveryEnabled);
    setCodEnabled(s.codEnabled);
    setUpiEnabled(s.upiEnabled);
    setDeliveryFee(String(s.deliveryFee ?? "0"));
    setFreeDeliveryAbove(s.freeDeliveryAbove == null ? "" : String(s.freeDeliveryAbove));
    setMinOrderAmount(String(s.minOrderAmount ?? "0"));
    setOnlineNote(s.onlineNote ?? "");
    setAvgPrepMinutes(s.avgPrepMinutes == null ? "" : String(s.avgPrepMinutes));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchOnlineSettings();
      setShops(res.shops);
      apply(res.setting);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (await block()) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await updateOnlineSettings({
        isEnabled,
        defaultShopId: defaultShopId || null,
        pickupEnabled,
        deliveryEnabled,
        codEnabled,
        upiEnabled,
        deliveryFee: Number(deliveryFee || 0),
        freeDeliveryAbove: freeDeliveryAbove.trim() === "" ? null : Number(freeDeliveryAbove),
        minOrderAmount: Number(minOrderAmount || 0),
        onlineNote: onlineNote.trim() || null,
        avgPrepMinutes: avgPrepMinutes.trim() === "" ? null : Number(avgPrepMinutes),
      });
      apply(res.setting);
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading online settings…</p>;
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Online settings</h1>
          <p className="text-sm text-muted-foreground">
            Brand-level online presence. Prices and orders are separate from the offline shop.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {setting && (
            <Badge variant={setting.isEnabled ? "default" : "outline"}>
              {setting.isEnabled ? "Online store open" : "Online store closed"}
            </Badge>
          )}
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw /> Reload
          </Button>
        </div>
      </div>

      {!canEdit && (
        <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
          Only the online owner or platform admin can change these settings. You can view them.
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {saved && <p className="text-sm text-emerald-600 dark:text-emerald-400">Settings saved.</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Availability</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <ToggleRow
              label="Online store enabled"
              hint="Turn the whole brand storefront on or off."
              checked={isEnabled}
              disabled={!canEdit}
              onChange={setIsEnabled}
            />
            <ToggleRow
              label="Pickup"
              hint="Customers can collect from the fulfilment shop."
              checked={pickupEnabled}
              disabled={!canEdit}
              onChange={setPickupEnabled}
            />
            <ToggleRow
              label="Delivery"
              checked={deliveryEnabled}
              disabled={!canEdit}
              onChange={setDeliveryEnabled}
            />
            <ToggleRow
              label="Cash on delivery"
              checked={codEnabled}
              disabled={!canEdit}
              onChange={setCodEnabled}
            />
            <ToggleRow
              label="UPI"
              checked={upiEnabled}
              disabled={!canEdit}
              onChange={setUpiEnabled}
            />

            <div className="space-y-1.5 pt-1">
              <Label htmlFor="default-shop">Fulfilment shop</Label>
              <select
                id="default-shop"
                value={defaultShopId}
                disabled={!canEdit}
                onChange={(e) => setDefaultShopId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm disabled:opacity-60"
              >
                <option value="">Not set</option>
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code}){s.city ? ` · ${s.city}` : ""}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Online orders take stock from this shop. One shop today; more later.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Charges &amp; notes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="delivery-fee">Delivery fee (₹)</Label>
                <Input
                  id="delivery-fee"
                  type="number"
                  min="0"
                  step="0.01"
                  value={deliveryFee}
                  disabled={!canEdit}
                  onChange={(e) => setDeliveryFee(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="free-above">Free delivery above (₹)</Label>
                <Input
                  id="free-above"
                  type="number"
                  min="0"
                  step="0.01"
                  value={freeDeliveryAbove}
                  disabled={!canEdit}
                  placeholder="No threshold"
                  onChange={(e) => setFreeDeliveryAbove(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="min-order">Minimum order (₹)</Label>
                <Input
                  id="min-order"
                  type="number"
                  min="0"
                  step="0.01"
                  value={minOrderAmount}
                  disabled={!canEdit}
                  onChange={(e) => setMinOrderAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prep">Avg. prep time (minutes)</Label>
                <Input
                  id="prep"
                  type="number"
                  min="0"
                  max="240"
                  value={avgPrepMinutes}
                  disabled={!canEdit}
                  placeholder="e.g. 20"
                  onChange={(e) => setAvgPrepMinutes(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="online-note">Storefront note</Label>
              <Input
                id="online-note"
                value={onlineNote}
                disabled={!canEdit}
                placeholder="Shown to customers, e.g. delivery hours"
                onChange={(e) => setOnlineNote(e.target.value)}
              />
            </div>

            <Button
              onClick={() => void save()}
              disabled={!canEdit || saving || offline}
              title={offline ? reason : undefined}
            >
              <Save /> {saving ? "Saving…" : "Save settings"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
