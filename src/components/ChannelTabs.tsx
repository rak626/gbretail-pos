"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";

type Tab = { href: string; label: string };

// Offline/Online switch for split sections. Only the platform admin inspects
// both channels; shop roles stay offline and online roles stay online, so the
// switch is not rendered for them.
export default function ChannelTabs({ tabs }: { tabs: Tab[] }) {
  const pathname = usePathname();
  const role = useAuthStore((s) => s.user?.role);

  if (role !== "SUPER_ADMIN") return null;

  // /admin is a prefix of /admin/storefront: only the most specific match wins,
  // otherwise both tabs look active.
  const bestHref = tabs
    .filter((t) => pathname === t.href || pathname.startsWith(`${t.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <div className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-md justify-center px-3 py-2">
        <div className="inline-flex w-full rounded-lg border bg-muted/50 p-1">
          {tabs.map((tab) => {
            const active = tab.href === bestHref;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex-1 rounded-md px-3 py-1.5 text-center text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
