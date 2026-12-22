"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import ShopDialog from "@/components/admin/ShopDialog";
import { useAuthStore } from "@/store/authStore";
import { fetchShops, fetchCounters, createShop, updateShop, deleteShop } from "@/lib/api";
import { useConfirm } from "@/components/confirm-dialog";
import { errorMessage, errorAlert } from "@/lib/userFacingError";
import { ErrorMessage } from "@/components/ui/error-message";
import { useOfflineBlock } from "@/hooks/useOfflineBlock";
import RefreshButton from "@/components/RefreshButton";
import { Shield, Store, Plus, Pencil, Monitor, Trash2, Power, Users, Package, Receipt, UserX } from "lucide-react";
import { cn } from "@/lib/utils";

type ShopOwner = { id: string; name: string; email: string; isActive: boolean } | null;
type ShopRow = {
  id: string;
  code?: string | null;
  name: string;
  address?: string | null;
  gstEnabled?: boolean | null;
  gstRate?: number | string | null;
  isActive: boolean;
  owner?: ShopOwner;
  staffCount?: number;
  productCount?: number;
  lastOrderAt?: string | null;
};

function lastBillLabel(iso?: string | null) {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days}d ago`;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const { confirm, notify } = useConfirm();
  const { offline, block, reason } = useOfflineBlock(notify);
  const [shops, setShops] = useState<ShopRow[]>([]);
  // Shop add/rename modal state (name + address both editable)
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogEditing, setDialogEditing] = useState<ShopRow | null>(null);
  const [dialogName, setDialogName] = useState("");
  const [dialogAddress, setDialogAddress] = useState("");
  const [dialogGstEnabled, setDialogGstEnabled] = useState(false);
  const [dialogGstRate, setDialogGstRate] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [dialogSaving, setDialogSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [countersByShop, setCountersByShop] = useState<Record<string, { id: string; name: string; isActive: boolean }[]>>({});

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const sData = await fetchShops<ShopRow>();
      setShops(sData.shops);
      const m: Record<string, typeof countersByShop[string]> = {};
      for (const s of sData.shops) {
        try {
          const cData = await fetchCounters<typeof countersByShop[string][number]>(s.id);
          m[s.id] = cData.counters;
        } catch {
          m[s.id] = [];
        }
      }
      setCountersByShop(m);
    } catch (e) {
      setError(errorMessage(e, "Failed to load shops"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === "SUPER_ADMIN") load();
  }, [user]);

  if (!user || user.role !== "SUPER_ADMIN") {
    return (
      <>
        <div className="flex-1 flex items-center justify-center p-8">
          <Card className="max-w-md w-full">
            <CardContent className="p-6 text-center">
              <Shield className="w-10 h-10 mx-auto text-destructive mb-3" />
              <div className="font-semibold">Access Denied</div>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  const openAddShop = () => {
    setDialogEditing(null);
    setDialogName("");
    setDialogAddress("");
    setDialogGstEnabled(false);
    setDialogGstRate("");
    setDialogError("");
    setDialogOpen(true);
  };

  const openEditShop = (s: ShopRow) => {
    setDialogEditing(s);
    setDialogName(s.name);
    setDialogAddress(s.address ?? "");
    setDialogGstEnabled(s.gstEnabled === true);
    setDialogGstRate(s.gstRate == null ? "" : String(Number(s.gstRate)));
    setDialogError("");
    setDialogOpen(true);
  };

  const handleSaveShop = async () => {
    if (await block()) return;
    const name = dialogName.trim();
    if (!name) return setDialogError("Shop name required");
    if (name.length > 100) return setDialogError("Name too long (max 100)");
    const parsedGstRate = Number(dialogGstRate);
    if (dialogGstEnabled && !(Number.isFinite(parsedGstRate) && parsedGstRate > 0 && parsedGstRate <= 28)) {
      return setDialogError("Enter GST rate between 0.01 and 28");
    }
    setDialogError("");
    setDialogSaving(true);
    try {
      const payload = {
        name,
        address: dialogAddress.trim() || null,
        gstEnabled: dialogGstEnabled,
        gstRate: Number.isFinite(parsedGstRate) && parsedGstRate >= 0 && parsedGstRate <= 28 ? Math.round((parsedGstRate + Number.EPSILON) * 100) / 100 : 0,
      };
      if (dialogEditing) {
        await updateShop(dialogEditing.id, payload);
      } else {
        await createShop(payload);
      }
      setDialogOpen(false);
      setDialogEditing(null);
      setDialogName("");
      setDialogAddress("");
      setDialogGstEnabled(false);
      setDialogGstRate("");
      await load();
    } catch (e) {
      setDialogError(errorMessage(e, "Failed to save shop"));
    } finally {
      setDialogSaving(false);
    }
  };

  const handleDeleteShop = async (id: string, name: string) => {
    if (await block()) return;
    const ok = await confirm({
      title: `Delete shop "${name}"?`,
      description: "The shop will be soft-deleted along with its counters. This can be restored later.",
      confirmText: "Delete shop",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteShop(id);
      await load();
    } catch (e) {
      await notify(errorAlert(e, "Delete failed"));
    }
  };

  const handleToggleShop = async (s: ShopRow) => {
    if (await block()) return;
    if (s.isActive) {
      const ok = await confirm({
        title: `Deactivate "${s.name}"?`,
        description: "Its owner and staff will not be able to log in until the shop is reactivated.",
        confirmText: "Deactivate",
        danger: true,
      });
      if (!ok) return;
    }
    setBusyId(s.id);
    try {
      await updateShop(s.id, { isActive: !s.isActive });
      setShops((prev) => prev.map((x) => (x.id === s.id ? { ...x, isActive: !s.isActive } : x)));
    } catch (e) {
      await notify(errorAlert(e, "Update failed"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="flex-1 overflow-auto p-4 pb-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-base font-semibold flex items-center gap-2"><Shield className="w-4 h-4 text-primary" /> Admin — Shops</h1>
            <div className="flex items-center gap-2">
              <RefreshButton onClick={load} loading={loading} />
              <Button size="sm" onClick={openAddShop} disabled={offline} title={offline ? reason : "Create a new shop"}><Plus className="w-4 h-4" /> Add shop</Button>
            </div>
          </div>

          <ErrorMessage message={error} />

          <Card>
            <CardHeader className="py-2 border-b flex items-center gap-2">
              <CardTitle className="text-sm">Shops</CardTitle>
              <Badge variant="outline">{loading ? "loading..." : `${shops.length} shop${shops.length === 1 ? "" : "s"}`}</Badge>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                {shops.map((s) => {
                  const counters = countersByShop[s.id] ?? [];
                  const dimmed = !s.isActive;
                  return (
                    <div key={s.id} className={cn("p-4 space-y-2.5 transition-opacity", dimmed && "opacity-60")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Store className="w-4 h-4 text-primary shrink-0" />
                            <span className="font-bold text-[15px] tracking-tight truncate">{s.name}</span>
                            {s.code && <Badge variant="outline" className="text-[10px] font-mono">{s.code}</Badge>}
                            <Badge variant={s.isActive ? "default" : "secondary"} className={cn("text-[10px]", s.isActive && "bg-primary")}>
                              {s.isActive ? "Active" : "Disabled"}
                            </Badge>
                            <Badge variant="outline" className="text-[10px] gap-1"><Monitor className="w-3 h-3" /> {counters.length} counter{counters.length === 1 ? "" : "s"}</Badge>
                            <Badge variant="outline" className="text-[10px]">{s.gstEnabled === true && Number(s.gstRate) > 0 ? `GST ${Number(s.gstRate)}%` : "GST off"}</Badge>
                          </div>
                          {s.address && <div className="text-xs text-muted-foreground mt-1 truncate">{s.address}</div>}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button variant="outline" size="sm" onClick={() => openEditShop(s)} disabled={offline} className="h-8 w-8 p-0" title={offline ? reason : "Rename shop (edit name & address)"} aria-label={`Rename ${s.name}`}>
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleToggleShop(s)}
                            disabled={busyId === s.id || offline}
                            className="h-8 gap-1.5 text-xs font-semibold"
                            title={offline ? reason : s.isActive ? "Deactivate shop (blocks staff login)" : "Reactivate shop"}
                          >
                            <Power className="w-3.5 h-3.5" /> {s.isActive ? "Deactivate" : "Activate"}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDeleteShop(s.id, s.name)} disabled={offline} className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive" title={offline ? reason : "Delete shop"}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="flex items-center gap-x-4 gap-y-1 flex-wrap text-xs text-muted-foreground pl-6">
                        <span className="inline-flex items-center gap-1.5">
                          {s.owner ? (
                            <><Users className="w-3.5 h-3.5" /> <span className="font-medium text-foreground">{s.owner.name}</span>{!s.owner.isActive && <span className="text-destructive font-semibold">(disabled)</span>}</>
                          ) : (
                            <><UserX className="w-3.5 h-3.5 text-amber-600" /> <span className="text-amber-600 font-semibold">No owner assigned</span></>
                          )}
                        </span>
                        <span className="inline-flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> {s.staffCount ?? 0} staff</span>
                        <span className="inline-flex items-center gap-1.5"><Package className="w-3.5 h-3.5" /> {s.productCount ?? 0} products</span>
                        <span className="inline-flex items-center gap-1.5"><Receipt className="w-3.5 h-3.5" /> Last bill: <span className="font-medium text-foreground">{lastBillLabel(s.lastOrderAt)}</span></span>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pl-6">
                        {counters.map((c) => (
                          <Badge key={c.id} variant="outline" className="gap-1.5 text-[11px]"><Monitor className="w-3 h-3" /> {c.name}{c.isActive ? "" : " (inactive)"}</Badge>
                        ))}
                        {counters.length === 0 && <span className="text-[11px] text-muted-foreground/70">No counters yet</span>}
                      </div>
                    </div>
                  );
                })}
                {shops.length === 0 && !loading && <div className="p-6 text-center text-sm text-muted-foreground">No shops yet — click Add shop above</div>}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
      <ShopDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingId={dialogEditing?.id ?? null}
        name={dialogName}
        setName={setDialogName}
        address={dialogAddress}
        setAddress={setDialogAddress}
        gstEnabled={dialogGstEnabled}
        setGstEnabled={setDialogGstEnabled}
        gstRate={dialogGstRate}
        setGstRate={setDialogGstRate}
        error={dialogError}
        saving={dialogSaving}
        offline={offline}
        offlineReason={reason}
        onSave={() => void handleSaveShop()}
      />
    </>
  );
}
