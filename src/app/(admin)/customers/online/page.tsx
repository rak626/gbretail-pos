"use client";

import PageContainer from "@/components/PageContainer";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorMessage } from "@/components/ui/error-message";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fetchOnlineCustomers, type OnlineCustomer } from "@/lib/onlineApi";
import { errorMessage } from "@/lib/userFacingError";

const LIMIT = 25;

function joined(value: string) {
  return new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function OnlineCustomersPage() {
  const [customers, setCustomers] = useState<OnlineCustomer[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async (append: boolean, cursor: string | null) => {
      setLoading(true);
      setError("");
      try {
        const res = await fetchOnlineCustomers({
          search: search || undefined,
          cursor: cursor || undefined,
          limit: LIMIT,
        });
        setCustomers((prev) => (append ? [...prev, ...res.customers] : res.customers));
        setNextCursor(res.nextCursor);
      } catch (e) {
        setError(errorMessage(e, "Failed to load online customers"));
      } finally {
        setLoading(false);
      }
    },
    [search],
  );

  useEffect(() => {
    void load(false, null);
  }, [load]);

  return (
    <PageContainer>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold">Online customers</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Storefront accounts, separate from shop customers and khata.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load(false, null)} disabled={loading}>
          <RefreshCw className={loading ? "animate-spin" : ""} /> Refresh
        </Button>
      </div>

      <Card>
        <CardHeader className="gap-4 border-b">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-primary" /> Customers
            </CardTitle>
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(searchInput.trim());
              }}
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Name, phone or email"
                  className="h-9 w-64 pl-8"
                />
              </div>
              <Button type="submit" variant="outline" size="sm">
                Search
              </Button>
            </form>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ErrorMessage message={error} />
          {loading && customers.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading customers…</p>
          ) : customers.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No online customers yet. Storefront sign-ups appear here.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Address</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                  <TableHead className="text-right">Spent</TableHead>
                  <TableHead>Joined</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map((customer) => (
                  <TableRow key={customer.id}>
                    <TableCell>
                      <div className="font-medium">{customer.name}</div>
                      <div className="text-xs text-muted-foreground">{customer.email}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{customer.phone}</TableCell>
                    <TableCell className="max-w-[260px] truncate text-sm text-muted-foreground">
                      {customer.address || "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{customer.orderCount}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      ₹{customer.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{joined(customer.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {nextCursor && (
            <div className="flex justify-center border-t p-3">
              <Button variant="outline" size="sm" onClick={() => void load(true, nextCursor)} disabled={loading}>
                {loading ? "Loading…" : "Load more"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
