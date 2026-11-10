import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { PageHeader, StatCard, SectionCard, TableSkeleton, StatusPill } from "@/components/app/ui-kit";
import { money, formatDate } from "@/lib/format";
import { RANGE_OPTIONS, resolveRange, type RangeKey } from "@/lib/date-range";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Banknote, PackageX, ReceiptText, TrendingUp, Users, Wallet } from "lucide-react";

export const Route = createFileRoute("/_protected/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — AutoParts POS" },
      { name: "description", content: "Live sales, profit, receivables and stock health for your spare-parts shop." },
      { property: "og:title", content: "Dashboard — AutoParts POS" },
      { property: "og:description", content: "Live sales, profit, receivables and stock health." },
    ],
  }),
  component: DashboardPage,
});

const PIE_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

function DashboardPage() {
  const [rangeKey, setRangeKey] = useState<RangeKey>("this_month");
  const range = useMemo(() => resolveRange(rangeKey), [rangeKey]);

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", rangeKey, range.from, range.to],
    queryFn: async () => {
      const [invoices, products, customers, expenses, payments] = await Promise.all([
        api
          .from("invoices")
          .select("id, invoice_no, invoice_date, total, paid, due, status, payment_status, customers(name)")
          .gte("invoice_date", range.from)
          .lte("invoice_date", range.to)
          .order("invoice_date", { ascending: false }),
        api.from("products").select("id, name, sku, quantity, alert_level, cost_price, sale_price"),
        api.from("customers").select("id", { count: "exact", head: true }),
        api.from("expenses").select("amount").gte("expense_date", range.from).lte("expense_date", range.to),
        api.from("payments").select("amount").gte("payment_date", range.from).lte("payment_date", range.to),
      ]);

      const inv = (invoices.data ?? []).filter((i) => i.status !== "cancelled");
      const prods = products.data ?? [];
      const sales = inv.reduce((s, i) => s + Number(i.total ?? 0), 0);
      const received = (payments.data ?? []).reduce((s, p) => s + Number(p.amount ?? 0), 0);
      const outstanding = inv.reduce((s, i) => s + Number(i.due ?? 0), 0);
      const expenseTotal = (expenses.data ?? []).reduce((s, e) => s + Number(e.amount ?? 0), 0);

      const byDay = new Map<string, number>();
      for (const i of inv) {
        const d = String(i.invoice_date).slice(0, 10);
        byDay.set(d, (byDay.get(d) ?? 0) + Number(i.total ?? 0));
      }
      const trend = [...byDay.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, total]) => ({ date: formatDate(date), total }));

      const lowStock = prods
        .filter((p) => Number(p.quantity ?? 0) <= Number(p.alert_level ?? 0))
        .sort((a, b) => Number(a.quantity) - Number(b.quantity))
        .slice(0, 8);

      const stockValue = prods.reduce((s, p) => s + Number(p.quantity ?? 0) * Number(p.cost_price ?? 0), 0);

      const statusSplit = ["paid", "partial", "unpaid"].map((st) => ({
        name: st,
        value: inv.filter((i) => i.payment_status === st).length,
      }));

      return {
        sales,
        received,
        outstanding,
        expenseTotal,
        stockValue,
        invoiceCount: inv.length,
        customerCount: customers.count ?? 0,
        recent: inv.slice(0, 8),
        trend,
        lowStock,
        statusSplit,
      };
    },
  });

  return (
    <div className="dash-scene -mx-4 -my-6 min-h-[calc(100vh-4rem)] space-y-6 px-4 py-6 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="dash-grid" aria-hidden />
      <div className="auth-orb -left-40 -top-40 size-[28rem]" style={{ background: "var(--dash-glow-1)" }} aria-hidden />
      <div className="auth-orb -right-32 top-1/3 size-[24rem]" style={{ background: "var(--dash-glow-2)", animationDelay: "-6s" }} aria-hidden />
      <PageHeader
        title="Dashboard"
        subtitle="Live pulse of your counter, stock and cash position"
        actions={
          <Select value={rangeKey} onValueChange={(v) => setRangeKey(v as RangeKey)}>
            <SelectTrigger className="w-[170px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGE_OPTIONS.map((p) => (
                <SelectItem key={p.key} value={p.key}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Sales" value={money(data?.sales ?? 0)} icon={TrendingUp} tone="brand" loading={isLoading} />
        <StatCard
          label="Cash received"
          value={money(data?.received ?? 0)}
          icon={Banknote}
          tone="success"
          loading={isLoading}
        />
        <StatCard
          label="Outstanding"
          value={money(data?.outstanding ?? 0)}
          icon={Wallet}
          tone="warning"
          loading={isLoading}
        />
        <StatCard
          label="Expenses"
          value={money(data?.expenseTotal ?? 0)}
          icon={ReceiptText}
          tone="danger"
          loading={isLoading}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard
          title="Sales trend"
          description={`${data?.invoiceCount ?? 0} invoices in range`}
          className="lg:col-span-2"
        >
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.trend ?? []}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <YAxis tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" width={70} />
                <Tooltip
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                  formatter={(v: number | string) => money(Number(v))}
                />
                <Area type="monotone" dataKey="total" stroke="var(--chart-1)" strokeWidth={2.5} fill="url(#salesFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Invoice status">
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.statusSplit ?? []}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={58}
                  outerRadius={92}
                  paddingAngle={4}
                >
                  {(data?.statusSplit ?? []).map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-4 text-xs capitalize">
            {(data?.statusSplit ?? []).map((s, i) => (
              <span key={s.name} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                {s.name}
              </span>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Recent invoices" className="lg:col-span-2">
          {isLoading ? (
            <TableSkeleton rows={5} cols={5} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 font-medium">Invoice</th>
                    <th className="py-2 font-medium">Customer</th>
                    <th className="py-2 text-right font-medium">Total</th>
                    <th className="py-2 text-right font-medium">Due</th>
                    <th className="py-2 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.recent ?? []).map((i) => (
                    <tr key={i.id} className="border-b border-border/60 transition-colors hover:bg-accent/40">
                      <td className="py-2.5 font-mono text-xs">{i.invoice_no}</td>
                      <td className="py-2.5">{i.customers?.name ?? "Walk-in"}</td>
                      <td className="py-2.5 text-right font-medium">{money(Number(i.total))}</td>
                      <td className="py-2.5 text-right">{money(Number(i.due))}</td>
                      <td className="py-2.5 text-right">
                        <StatusPill status={i.payment_status} />
                      </td>
                    </tr>
                  ))}
                  {!data?.recent.length ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                        No invoices in this range yet.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Low stock alerts">
          <div className="space-y-2.5">
            {(data?.lowStock ?? []).map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{p.sku}</p>
                </div>
                <Badge variant="destructive">{Number(p.quantity)}</Badge>
              </div>
            ))}
            {!data?.lowStock.length ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Stock levels are healthy.</p>
            ) : null}
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Stock value" value={money(data?.stockValue ?? 0)} icon={PackageX} loading={isLoading} />
        <StatCard label="Customers" value={String(data?.customerCount ?? 0)} icon={Users} loading={isLoading} />
        <StatCard label="Invoices" value={String(data?.invoiceCount ?? 0)} icon={ReceiptText} loading={isLoading} />
        <StatCard
          label="Net (sales - expenses)"
          value={money((data?.sales ?? 0) - (data?.expenseTotal ?? 0))}
          icon={TrendingUp}
          tone="success"
          loading={isLoading}
        />
      </div>
    </div>
  );
}
