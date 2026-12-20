"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { canAccessPath } from "@/lib/access";

type Tab = { href: string; label: string };

// Offline/Online switch shared by every split section. Both tabs always show
// so every section looks the same; a channel the role cannot open is disabled
// instead of hidden.
export default function ChannelTabs({ tabs }: { tabs: Tab[] }) {
  const pathname = usePathname();
  const role = useAuthStore((s) => s.user?.role);
  // /admin is a prefix of /admin/storefront: only the most specific match wins,
  // otherwise both tabs look active.
  const bestHref = tabs
    .filter((t) => pathname === t.href || pathname.startsWith(`${t.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <div className="sticky top-0 z-20 flex items-center gap-1 border-b bg-card/95 px-3 backdrop-blur md:px-6">
      {tabs.map((tab) => {
        const active = tab.href === bestHref;
        if (!canAccessPath(role, tab.href)) {
          return (
            <span
              key={tab.href}
              aria-disabled="true"
              title="Not available for your role"
              className="cursor-not-allowed border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-muted-foreground/40"
            >
              {tab.label}
            </span>
          );
        }
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
