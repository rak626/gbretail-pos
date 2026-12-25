"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Clock3, Keyboard } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { ModeToggle } from "@/components/mode-toggle";
import { useOnlineStore, OnlineDot } from "@/store/onlineStore";
import UserMenu from "@/components/UserMenu";
import CounterPicker from "@/components/CounterPicker";
import ShopBadge from "@/components/ShopBadge";
import HeldPill from "@/components/pos/HeldPill";
import ScanSoundToggle from "@/components/pos/ScanSoundToggle";

/**
 * Kiosk top strip — same status pills as the admin TopBar (clock, online,
 * theme) so staff get identical orientation on billing and admin screens.
 */
export default function PosTopStrip() {
  const [time, setTime] = useState("");
  const startOnline = useOnlineStore((s) => s.start);
  const stopOnline = useOnlineStore((s) => s.stop);
  // Scan sound is a billing control — only show it on the billing route.
  const isBillingRoute = usePathname() === "/";

  useEffect(() => {
    startOnline();
    return () => stopOnline();
  }, [startOnline, stopOnline]);

  useEffect(() => {
    const tick = () => setTime(new Date().toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }));
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, []);

  return (
    <header className="h-14 shrink-0 bg-card border-b flex items-center justify-between px-3 gap-3 z-30">
      <div className="flex items-center gap-3 min-w-0">
        <BrandLogo className="shrink-0" />
        <span className="h-6 w-px bg-border hidden sm:block shrink-0" aria-hidden />
        <ShopBadge className="ml-0.5" />
        <CounterPicker className="shrink-0" />
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Badge variant="outline" className="hidden xl:flex items-center gap-1.5 rounded-full">
          <Clock3 className="w-3.5 h-3.5" />
          <span className="text-xs font-medium tabular-nums opacity-95">{time || "—"}</span>
        </Badge>
        <HeldPill />
        {isBillingRoute && <ScanSoundToggle />}
        <OnlineDot />
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:text-foreground hover:bg-muted"
          title="Keyboard shortcuts (?)"
          aria-label="Keyboard shortcuts"
          onClick={() => window.dispatchEvent(new CustomEvent("open-shortcut-help"))}
        >
          <Keyboard className="w-4 h-4" />
        </Button>
        <ModeToggle className="text-muted-foreground hover:text-foreground hover:bg-muted" />
        <UserMenu />
      </div>
    </header>
  );
}
