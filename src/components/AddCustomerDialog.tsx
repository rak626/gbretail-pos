"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useCartStore } from "@/store/cartStore";
import { createCustomer, fetchCustomers, updateCustomer } from "@/lib/api";
import { errorMessage } from "@/lib/userFacingError";
import { ErrorMessage } from "@/components/ui/error-message";
import type { Customer } from "@/db/database";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Kbd } from "@/components/ui/kbd";
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Phone, User, Clock3, Loader2 } from "lucide-react";

const digits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "").slice(0, 10);

/** Customer as the bill store keeps it (phone always a string, dates epoch ms). */
function toBillCustomer(c: Customer) {
  const createdAt = typeof c.createdAt === "number" ? c.createdAt : new Date(c.createdAt).getTime();
  const updatedAt = typeof c.updatedAt === "number" ? c.updatedAt : new Date(c.updatedAt).getTime();
  return {
    id: c.id,
    name: c.name,
    phone: c.phone ?? "",
    balance: c.balance ?? 0,
    createdAt: Number.isNaN(createdAt) ? Date.now() : createdAt,
    updatedAt: Number.isNaN(updatedAt) ? Date.now() : updatedAt,
  };
}

export default function AddCustomerDialog() {
  const { addCustomerModalOpen, closeAddCustomerModal, setCurrentCustomer, currentCustomer } = useCartStore();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [suggestions, setSuggestions] = useState<Customer[]>([]);
  const [recent, setRecent] = useState<Customer[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [activeIdx, setActiveIdx] = useState(-1);
  const nameRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  // Load recent customers when modal opens; prefill from the customer already
  // on the bill so its phone can be corrected on reopen.
  useEffect(() => {
    if (addCustomerModalOpen) {
      const current = useCartStore.getState().currentCustomer;
      setName(current?.name ?? "");
      setPhone(digits(current?.phone));
      fetchCustomers(undefined, 10)
        .then((list) => setRecent(list as unknown as Customer[]))
        .catch(() => setRecent([]));
      const focusTimer = setTimeout(() => nameRef.current?.focus(), 100);
      return () => clearTimeout(focusTimer);
    }
    setName("");
    setPhone("");
    setSuggestions([]);
    setShowSuggest(false);
    setError("");
    setSaving(false);
    setActiveIdx(-1);
    if (abortRef.current) abortRef.current.abort();
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, [addCustomerModalOpen]);

  const doSearch = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2 || trimmed.startsWith(" ")) {
      setSuggestions([]);
      setShowSuggest(false);
      return;
    }
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const results = await fetchCustomers(trimmed, 8, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const list = results as unknown as Customer[];
      setSuggestions(list);
      setShowSuggest(true);
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      setShowSuggest(false);
    }
  }, []);

  const scheduleSearch = useCallback(
    (q: string) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      // phone also searches; if both empty show recent
      if (!q.trim() || q.trim().length < 2) {
        setSuggestions([]);
        // show recent when empty and modal open
        if (!q.trim() && recent.length > 0) {
          setShowSuggest(true);
        } else {
          setShowSuggest(false);
        }
        return;
      }
      debounceRef.current = setTimeout(() => doSearch(q), 280);
    },
    [doSearch, recent]
  );

  const handleNameChange = (v: string) => {
    setName(v);
    setError("");
    scheduleSearch(v);
    // Clearing the name starts a fresh form (drops the prefilled phone too).
    if (!v.trim()) {
      setPhone("");
      if (recent.length > 0) setShowSuggest(true);
    }
  };

  const handlePhoneChange = (v: string) => {
    const next = digits(v);
    setPhone(next);
    setError("");
    scheduleSearch(next);
  };

  const handleSelect = (c: Customer) => {
    setCurrentCustomer(toBillCustomer(c));
    closeAddCustomerModal();
  };

  const handleSave = async () => {
    setError("");
    const trimmedName = name.trim();
    const trimmedPhone = digits(phone);

    if (!trimmedName) {
      setError("Customer name is required");
      return;
    }
    if (trimmedPhone && !/^\d{10}$/.test(trimmedPhone)) {
      setError("Enter a valid 10-digit phone number or leave empty");
      return;
    }

    // Same name as the customer on the bill → edit that customer's phone.
    // A different name is treated as a new customer (never overwrite).
    if (currentCustomer && currentCustomer.name.trim().toLowerCase() === trimmedName.toLowerCase()) {
      if (digits(currentCustomer.phone) === trimmedPhone) {
        closeAddCustomerModal();
        return;
      }
      setSaving(true);
      try {
        const updated = await updateCustomer(currentCustomer.id, { phone: trimmedPhone || null });
        setCurrentCustomer(toBillCustomer(updated));
        closeAddCustomerModal();
      } catch (e) {
        setError(errorMessage(e, "Failed to update customer"));
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      // Exact name+phone already exists → select it instead of creating a duplicate.
      if (trimmedPhone) {
        const pool = [...suggestions, ...recent];
        const phoneMatch = pool.find((c) => digits(c.phone) === trimmedPhone);
        if (phoneMatch && phoneMatch.name.trim().toLowerCase() === trimmedName.toLowerCase()) {
          setCurrentCustomer(toBillCustomer(phoneMatch));
          closeAddCustomerModal();
          return;
        }
      }
      const customer = await createCustomer({ name: trimmedName, phone: trimmedPhone || undefined });
      setCurrentCustomer(toBillCustomer(customer));
      closeAddCustomerModal();
    } catch (e) {
      setError(errorMessage(e, "Failed to save customer"));
    } finally {
      setSaving(false);
    }
  };

  const handleFocusName = () => {
    if (!name.trim() && recent.length > 0) {
      setSuggestions(recent.slice(0, 5));
      setShowSuggest(true);
      return;
    }
    if (name.trim().length >= 2) {
      doSearch(name);
    } else if (recent.length > 0) {
      setSuggestions(recent.slice(0, 5));
      setShowSuggest(true);
    }
  };

  const handleFocusPhone = () => {
    if (phone.trim().length >= 2) {
      doSearch(phone);
    } else if (!name.trim() && recent.length > 0) {
      setSuggestions(recent.slice(0, 5));
      setShowSuggest(true);
    }
  };

  const displayList = suggestions.length > 0 ? suggestions : (!name.trim() && !phone.trim() && recent.length > 0 ? recent.slice(0, 5) : []);
  const isRecentMode = suggestions.length === 0 && !name.trim() && !phone.trim() && recent.length > 0;
  const editingExisting = !!currentCustomer && currentCustomer.name.trim().toLowerCase() === name.trim().toLowerCase();

  // Keyboard nav (mirrors POS SearchBar): arrows cycle, Enter selects highlighted.
  useEffect(() => {
    if (showSuggest && displayList.length > 0) setActiveIdx(0);
    else setActiveIdx(-1);
  }, [showSuggest, suggestions, recent, name, phone]);

  const moveActive = (delta: 1 | -1) => {
    setActiveIdx((prev) => {
      if (displayList.length === 0) return -1;
      const next = prev < 0 ? 0 : (prev + delta + displayList.length) % displayList.length;
      requestAnimationFrame(() => {
        const el = listRef.current?.querySelector(`[data-index="${next}"]`);
        el?.scrollIntoView({ block: "nearest" });
      });
      return next;
    });
  };

  // Modal-local shortcuts, capture phase so they win over the billing screen
  // (same pattern as HeldBillsDialog): ↑/↓ browse, Enter picks or saves,
  // Esc closes the dropdown first, F3 toggles the dialog.
  useEffect(() => {
    if (!addCustomerModalOpen) return;
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;

      if (e.key === "F3") {
        e.preventDefault();
        e.stopPropagation();
        if (!saving) closeAddCustomerModal();
        return;
      }

      if (e.key === "Escape") {
        if (!showSuggest) return; // let the dialog close itself
        e.preventDefault();
        e.stopPropagation();
        setShowSuggest(false);
        setActiveIdx(-1);
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
        if (displayList.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        if (!showSuggest) {
          setShowSuggest(true);
          setActiveIdx(0);
          return;
        }
        moveActive(e.key === "ArrowDown" ? 1 : -1);
        return;
      }

      if (e.key !== "Enter") return;
      // Cancel / Save keep their native Enter activation.
      if (tag === "BUTTON") return;
      if (tag === "TEXTAREA" || target?.isContentEditable) return;
      if (showSuggest && activeIdx >= 0 && activeIdx < displayList.length) {
        e.preventDefault();
        e.stopPropagation();
        handleSelect(displayList[activeIdx]!);
        return;
      }
      if (name.trim() && !saving) {
        e.preventDefault();
        e.stopPropagation();
        void handleSave();
      }
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, [addCustomerModalOpen, saving, showSuggest, displayList, activeIdx, name, closeAddCustomerModal, handleSelect, handleSave, moveActive]);

  return (
    <Dialog open={addCustomerModalOpen} onOpenChange={(o) => !o && !saving && closeAddCustomerModal()}>
      <DialogContent className="sm:max-w-[560px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4">
          <DialogTitle className="text-[16px] flex items-center gap-2">
            <User className="w-4 h-4 text-primary" /> Select Customer
          </DialogTitle>
        </DialogHeader>

        <div className="px-6 pb-6 space-y-4">
          {/* Name with autocomplete */}
          <div className="space-y-2">
            <Label htmlFor="customer-name" className="text-[13px] font-semibold">
              Name <span className="text-destructive">*</span>
            </Label>
            <div className="relative">
              <Input
                ref={nameRef}
                id="customer-name"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                onFocus={handleFocusName}
                placeholder="e.g., Ramesh Kumar"
                className="h-11 text-[15px] pr-8"
                autoComplete="off"
                disabled={saving}
                role="combobox"
                aria-expanded={showSuggest && displayList.length > 0}
                aria-activedescendant={activeIdx >= 0 ? `customer-opt-${activeIdx}` : undefined}
                aria-controls="customer-suggest-list"
              />
            </div>

            {/* Suggestions dropdown */}
            {showSuggest && (
              <div className="rounded-lg border bg-card shadow-md overflow-hidden">
                <Command shouldFilter={false} value={displayList[activeIdx]?.id ?? ""} className="rounded-lg">
                  <CommandList ref={listRef} id="customer-suggest-list" role="listbox" aria-label="Customer suggestions">
                    {displayList.length > 0 ? (
                      <>
                        {isRecentMode && (
                          <div className="px-3 pt-2 pb-1 text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <Clock3 className="w-3 h-3" /> Recent customers
                          </div>
                        )}
                        <CommandGroup>
                          {displayList.map((c, idx) => (
                            <CommandItem
                              key={c.id}
                              id={`customer-opt-${idx}`}
                              role="option"
                              value={c.id}
                              data-index={idx}
                              onSelect={() => handleSelect(c)}
                              onMouseMove={() => setActiveIdx(idx)}
                              className="flex items-center justify-between gap-2 py-2.5 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-medium truncate">
                                  {c.name}
                                </div>
                                {c.phone ? (
                                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                                    <Phone className="w-3 h-3" /> {c.phone}
                                  </div>
                                ) : (
                                  <div className="text-xs text-muted-foreground">No phone</div>
                                )}
                              </div>
                              {c.balance > 0 ? (
                                <Badge variant="destructive" className="text-[11px] shrink-0">
                                  Due ₹{c.balance.toFixed(0)}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-[11px] shrink-0">
                                  No due
                                </Badge>
                              )}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </>
                    ) : (
                      <CommandEmpty className="py-4 text-center">
                        <div className="text-sm text-muted-foreground">
                          No matching customers for &ldquo;{name || phone}&rdquo;
                        </div>
                      </CommandEmpty>
                    )}
                  </CommandList>
                </Command>
              </div>
            )}
          </div>

          {/* Phone */}
          <div className="space-y-2">
            <Label htmlFor="customer-phone" className="text-[13px] font-semibold">
              Phone
            </Label>
            <Input
              id="customer-phone"
              value={phone}
              onChange={(e) => handlePhoneChange(e.target.value)}
              onFocus={handleFocusPhone}
              placeholder="10-digit mobile number"
              inputMode="numeric"
              className="h-11 text-[15px] font-mono"
              disabled={saving}
              autoComplete="off"
            />
          </div>

          <ErrorMessage message={error} />
        </div>

        <DialogFooter className="p-5 sm:justify-end gap-3 border-t bg-muted/20">
          <span className="mr-auto hidden sm:inline-flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> select • <Kbd>Enter</Kbd> save • <Kbd>Esc</Kbd> close • <Kbd>F3</Kbd> toggle
          </span>
          <Button variant="outline" onClick={closeAddCustomerModal} disabled={saving} className="h-11 px-6 min-w-[110px] text-sm">
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || !name.trim()} className="h-11 px-6 min-w-[160px] text-sm">
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Saving...
              </>
            ) : editingExisting ? (
              "Update"
            ) : (
              "Save & Select"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
