"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
  createOnlineStaff,
  deleteOnlineStaff,
  fetchOnlineStaff,
  updateOnlineStaff,
  type OnlineStaff,
} from "@/lib/onlineApi";
import { isOnlineOwner } from "@/lib/roles";
import { errorMessage } from "@/lib/userFacingError";
import { useAuthStore } from "@/store/authStore";

export default function OnlineTeamPage() {
  const user = useAuthStore((s) => s.user);
  const canManage = isOnlineOwner(user?.role) || user?.role === "SUPER_ADMIN";
  const { confirm } = useConfirm();
  const { offline, block, reason } = useOfflineBlock();

  const [staff, setStaff] = useState<OnlineStaff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<OnlineStaff | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchOnlineStaff();
      setStaff(res.staff);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  function openAdd() {
    setEditing(null);
    setName("");
    setEmail("");
    setPassword("");
    setIsActive(true);
    setDialogError(null);
    setOpen(true);
  }

  function openEdit(member: OnlineStaff) {
    setEditing(member);
    setName(member.name);
    setEmail(member.email);
    setPassword("");
    setIsActive(member.isActive);
    setDialogError(null);
    setOpen(true);
  }

  async function save() {
    if (await block()) return;
    setSaving(true);
    setDialogError(null);
    try {
      if (editing) {
        await updateOnlineStaff(editing.id, {
          name,
          email,
          isActive,
          ...(password.trim() ? { password } : {}),
        });
      } else {
        await createOnlineStaff({ name, email, password });
      }
      setOpen(false);
      await load();
    } catch (e) {
      setDialogError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove(member: OnlineStaff) {
    if (await block()) return;
    const ok = await confirm({
      title: `Remove ${member.name}?`,
      description: "Their sessions end immediately. Online orders they handled keep their name.",
      confirmText: "Remove",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteOnlineStaff(member.id);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  if (!canManage) {
    return (
      <div className="p-4 md:p-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Online team</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Only the online owner can view and manage the online team.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Online team</h1>
          <p className="text-sm text-muted-foreground">
            Brand-level accounts. They have no shop or counter and only see the online section.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
          <Button size="sm" onClick={openAdd}>
            <Plus /> Add staff
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Members ({staff.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {error ? (
            <p className="py-6 text-sm text-destructive">{error}</p>
          ) : loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading team…</p>
          ) : staff.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No online team yet. Add your first staff member.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {staff.map((member) => {
                  const isSelf = member.id === user?.id;
                  const editable = member.role === "ONLINE_STAFF";
                  return (
                    <TableRow key={member.id}>
                      <TableCell className="font-medium">
                        {member.name}
                        {isSelf && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{member.email}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {member.role === "ONLINE_OWNER" ? "Online owner" : "Online staff"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={member.isActive ? "default" : "outline"}>
                          {member.isActive ? "Active" : "Disabled"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {editable ? (
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" onClick={() => openEdit(member)} aria-label="Edit">
                              <Pencil />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive"
                              disabled={isSelf}
                              onClick={() => void remove(member)}
                              aria-label="Remove"
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Owner</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit online staff" : "Add online staff"}</DialogTitle>
            <DialogDescription>
              Staff can process online orders but cannot change settings, prices or the team.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="staff-name">Name</Label>
              <Input id="staff-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="staff-email">Email</Label>
              <Input
                id="staff-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="staff-password">
                {editing ? "New password (leave blank to keep)" : "Password"}
              </Label>
              <Input
                id="staff-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </div>
            {editing && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="size-4 rounded border-input"
                />
                Account active
              </label>
            )}
            {dialogError && <p className="text-sm text-destructive">{dialogError}</p>}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              onClick={() => void save()}
              disabled={saving || offline}
              title={offline ? reason : undefined}
            >
              {saving ? "Saving…" : editing ? "Save changes" : "Create staff"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
