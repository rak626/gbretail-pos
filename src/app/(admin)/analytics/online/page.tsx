"use client";

import PageContainer from "@/components/PageContainer";
import { useCallback, useEffect, useState } from "react";
import { BarChart3, IndianRupee, Package, RefreshCw, Repeat, ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorMessage } from "@/components/ui/error-message";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fetchOnlineAnalytics, money, type OnlineAnalytics } from "@/lib/onlineApi";
import { errorMessage } from "@/lib/userFacingError";

const RANGES = [7, 30, 90];

export default function OnlineAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<OnlineAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await fetchOnlineAnalytics({ days }));
    } catch (e) {
      setError(errorMessage(e, "Failed to load online analytics"));
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxDay = Math.max(1, ...(data?.daily.map((d) => d.revenue) ?? [1]));

  return (
    <PageContainer>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold">Online analytics</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Brand storefront only. Offline shop sales and khata are counted elsewhere.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {RANGES.map((range) => (
            <Button
              key={range}
              size="sm"
              variant={days === range ? "default" : "outline"}
              onClick={() => setDays(range)}
            >
              {range}d
            </Button>
          ))}
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
        </div>
      </div>

      <ErrorMessage message={error} />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Online orders" value={data?.summary.orders ?? "—"} icon={ShoppingBag} />
        <StatCard label="Online revenue" value={data ? `₹${money(data.summary.revenue)}` : "—"} icon={IndianRupee} />
        <StatCard label="Avg order value" value={data ? `₹${money(data.summary.avgOrderValue)}` : "—"} icon={BarChart3} />
        <StatCard
          label="Customers"
          value={data?.summary.customers ?? "—"}
          subtext={data ? `${data.summary.repeatCustomers} repeat` : undefined}
          icon={Repeat}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="border-b py-3">
            <CardTitle className="text-sm">Daily online revenue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 p-4">
            {loading && !data ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
            ) : (
              (data?.daily ?? []).map((day) => (
                <div key={day.date} className="flex items-center gap-2 text-xs">
                  <span className="w-20 shrink-0 tabular-nums text-muted-foreground">{day.date.slice(5)}</span>
                  <div className="h-4 flex-1 overflow-hidden rounded bg-muted">
                    <div
                      className="h-full rounded bg-primary/70"
                      style={{ width: `${Math.round((day.revenue / maxDay) * 100)}%` }}
                    />
                  </div>
                  <span className="w-20 shrink-0 text-right tabular-nums">₹{money(day.revenue)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="border-b py-3">
              <CardTitle className="text-sm">Order status</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2 p-4">
              {data && Object.keys(data.statusCounts).length > 0 ? (
                Object.entries(data.statusCounts).map(([status, count]) => (
                  <Badge key={status} variant="secondary" className="capitalize">
                    {status.replaceAll("_", " ")} · {count}
                  </Badge>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No orders in this range.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b py-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Package className="size-4" /> Top online products
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.topProducts ?? []).map((product) => (
                    <TableRow key={product.name}>
                      <TableCell className="max-w-[220px] truncate">{product.name}</TableCell>
                      <TableCell className="text-right tabular-nums">{product.qty}</TableCell>
                      <TableCell className="text-right tabular-nums">₹{money(product.revenue)}</TableCell>
                    </TableRow>
                  ))}
                  {data && data.topProducts.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="py-6 text-center text-sm text-muted-foreground">
                        No online sales in this range.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
