import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader, SectionCard, TableSkeleton, EmptyState, NoAccess, StatCard, Pager } from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, BarChart3, Printer, ArrowUpDown } from "lucide-react";
import { downloadCsv, printElement } from "@/lib/export";
import { money, num, formatDate } from "@/lib/format";
import { SearchInput } from "@/components/app/ui-kit";
import { DateRangeFilter, FilterBar, MultiSelect, inRange, useDateRange } from "@/components/app/filters";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";
import { groupLines, seriesBy, useReportData, type GroupRow, type SaleLine } from "@/lib/reports";
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

export const Route = createFileRoute("/_protected/reports")({
  head: () => ({
    meta: [
      { title: "Reports — AutoParts POS" },
      {
        name: "description",
        content: "Sales, profit, purchase, expense and inventory reports with live charts and advanced filters.",
      },
      { property: "og:title", content: "Reports — AutoParts POS" },
      { property: "og:description", content: "Every report with summary cards, charts, filters and exports." },
    ],
  }),
  component: ReportsPage,
});

type ReportKey =
  | "total_sales"
  | "daily_sales"
  | "monthly_sales"
  | "yearly_sales"
  | "product_sales"
  | "customer_sales"
  | "vehicle_sales"
  | "brand_sales"
  | "category_sales"
  | "gross_profit"
  | "net_profit"
  | "purchases"
  | "suppliers"
  | "customer_due"
  | "supplier_due"
  | "expenses"
  | "bank"
  | "ledger";

const REPORTS: { key: ReportKey; label: string; group: string }[] = [
  { key: "total_sales", label: "Total Sales", group: "Sales" },
  { key: "daily_sales", label: "Daily Sales", group: "Sales" },
  { key: "monthly_sales", label: "Monthly Sales", group: "Sales" },
  { key: "yearly_sales", label: "Yearly Sales", group: "Sales" },
  { key: "product_sales", label: "Product Sales", group: "Sales" },
  { key: "customer_sales", label: "Customer Sales", group: "Sales" },
  { key: "vehicle_sales", label: "Vehicle Sales", group: "Sales" },
  { key: "brand_sales", label: "Brand Sales", group: "Sales" },
  { key: "category_sales", label: "Category Sales", group: "Sales" },
  { key: "gross_profit", label: "Gross Profit", group: "Profit" },
  { key: "net_profit", label: "Net Profit", group: "Profit" },
  { key: "purchases", label: "Purchase Report", group: "Procurement" },
  { key: "suppliers", label: "Supplier Report", group: "Procurement" },
  { key: "customer_due", label: "Customer Due", group: "Finance" },
  { key: "supplier_due", label: "Supplier Due", group: "Finance" },
  { key: "expenses", label: "Expenses", group: "Finance" },
  { key: "bank", label: "Bank", group: "Finance" },
  { key: "ledger", label: "Ledger", group: "Finance" },
];

const PAGE_SIZE = 15;

const CHART_COLORS = {
  revenue: "hsl(var(--chart-1, 38 92% 50%))",
  cost: "hsl(var(--chart-2, 215 20% 55%))",
  profit: "hsl(var(--chart-3, 152 60% 42%))",
};

interface TableRowData {
  id: string;
  cells: (string | number)[];
  raw: Record<string, string | number>;
}

function ReportsPage() {
  const { can } = useAuth();
  const { data, isLoading } = useReportData();
  const dr = useDateRange("this_month");

  const [report, setReport] = useState<ReportKey>("total_sales");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [sortDesc, setSortDesc] = useState(true);

  const [customerIds, setCustomerIds] = useState<string[]>([]);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [brandIds, setBrandIds] = useState<string[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [vehicleIds, setVehicleIds] = useState<string[]>([]);
  const [supplierIds, setSupplierIds] = useState<string[]>([]);
  const [userIds, setUserIds] = useState<string[]>([]);
  const [payStatus, setPayStatus] = useState<string>("all");

  const meta = REPORTS.find((r) => r.key === report)!;

  /* ---------------- filtered sale lines (shared by all sales/profit reports) ---------------- */
  const lines: SaleLine[] = useMemo(() => {
    if (!data) return [];
    return data.lines.filter((l) => {
      if (dr.key !== "all" && !inRange(l.date, dr.range)) return false;
      if (customerIds.length && !(l.customerId && customerIds.includes(l.customerId))) return false;
      if (productIds.length && !(l.productId && productIds.includes(l.productId))) return false;
      if (brandIds.length && !(l.brandId && brandIds.includes(l.brandId))) return false;
      if (categoryIds.length && !(l.categoryId && categoryIds.includes(l.categoryId))) return false;
      if (vehicleIds.length && !(l.vehicleId && vehicleIds.includes(l.vehicleId))) return false;
      if (userIds.length && !(l.userId && userIds.includes(l.userId))) return false;
      if (payStatus !== "all" && l.paymentStatus !== payStatus) return false;
      return true;
    });
  }, [data, dr.key, dr.range, customerIds, productIds, brandIds, categoryIds, vehicleIds, userIds, payStatus]);

  const invoiceIds = useMemo(() => new Set(lines.map((l) => l.invoiceId)), [lines]);
  const filteredInvoices = useMemo(
    () => (data?.invoices ?? []).filter((i) => invoiceIds.has(i.id)),
    [data, invoiceIds],
  );

  const nameOf = (list: { id: string; name: string }[] | undefined, id: string | null, fallback = "—") =>
    (id && list?.find((x) => x.id === id)?.name) || fallback;

  /* ---------------- per-report table + chart ---------------- */
  const built = useMemo(() => {
    if (!data) {
      return {
        columns: [] as string[],
        rows: [] as TableRowData[],
        chart: [] as { label: string; revenue: number; cost: number; profit: number }[],
        chartKeys: ["revenue"] as ("revenue" | "cost" | "profit")[],
        numericFrom: 1,
        cards: [] as { label: string; value: string; tone: "brand" | "success" | "warning" | "danger" | "info" }[],
      };
    }

    const groupToRows = (rows: GroupRow[]): TableRowData[] =>
      rows.map((r) => ({
        id: r.key,
        cells: [r.label + (r.hint ? ` (${r.hint})` : ""), r.qty, r.invoices, r.revenue, r.cost, r.profit],
        raw: {
          name: r.label,
          qty: r.qty,
          invoices: r.invoices,
          revenue: r.revenue,
          cost: r.cost,
          profit: r.profit,
        },
      }));

    const groupColumns = ["Name", "Qty", "Invoices", "Revenue", "Cost", "Profit"];
    const salesTotals = {
      revenue: lines.reduce((s, l) => s + l.revenue, 0),
      cost: lines.reduce((s, l) => s + l.cost, 0),
      profit: lines.reduce((s, l) => s + l.profit, 0),
      qty: lines.reduce((s, l) => s + l.qty, 0),
    };
    const tax = filteredInvoices.reduce((s, i) => s + num(i.tax_amount), 0);
    const paid = filteredInvoices.reduce((s, i) => s + num(i.paid), 0);
    const due = filteredInvoices.reduce((s, i) => s + num(i.due), 0);
    const discount = filteredInvoices.reduce((s, i) => s + num(i.discount), 0);

    const expensesInRange = data.expenses.filter((e) => dr.key === "all" || inRange(e.expense_date, dr.range));
    const purchasesInRange = data.purchases.filter(
      (p) =>
        (dr.key === "all" || inRange(p.purchase_date, dr.range)) &&
        (supplierIds.length === 0 || (p.supplier_id && supplierIds.includes(p.supplier_id))),
    );
    const expenseTotal = expensesInRange.reduce((s, e) => s + num(e.amount), 0);

    switch (report) {
      case "total_sales": {
        const rows: TableRowData[] = filteredInvoices.map((i) => ({
          id: i.id,
          cells: [
            i.invoice_no,
            formatDate(i.invoice_date),
            nameOf(data.customers, i.customer_id, "Walk-in"),
            nameOf(data.vehicles, i.vehicle_id),
            num(i.total),
            num(i.paid),
            num(i.due),
          ],
          raw: {
            invoice: i.invoice_no,
            date: i.invoice_date,
            customer: nameOf(data.customers, i.customer_id, "Walk-in"),
            vehicle: nameOf(data.vehicles, i.vehicle_id),
            total: num(i.total),
            paid: num(i.paid),
            due: num(i.due),
          },
        }));
        return {
          columns: ["Invoice", "Date", "Customer", "Vehicle", "Total", "Paid", "Due"],
          rows,
          chart: seriesBy(lines, "day"),
          chartKeys: ["revenue", "profit"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 4,
          cards: [
            { label: "Revenue", value: money(salesTotals.revenue), tone: "brand" as const },
            { label: "Invoices", value: String(filteredInvoices.length), tone: "info" as const },
            { label: "Received", value: money(paid), tone: "success" as const },
            { label: "Outstanding", value: money(due), tone: "warning" as const },
          ],
        };
      }
      case "daily_sales":
      case "monthly_sales":
      case "yearly_sales": {
        const bucket = report === "daily_sales" ? "day" : report === "monthly_sales" ? "month" : "year";
        const s = seriesBy(lines, bucket);
        return {
          columns: ["Period", "Qty", "Revenue", "Cost", "Profit"],
          rows: s.map((p) => ({
            id: p.label,
            cells: [p.label, p.qty, p.revenue, p.cost, p.profit],
            raw: { period: p.label, qty: p.qty, revenue: p.revenue, cost: p.cost, profit: p.profit },
          })),
          chart: s,
          chartKeys: ["revenue", "cost", "profit"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 1,
          cards: [
            { label: "Revenue", value: money(salesTotals.revenue), tone: "brand" as const },
            { label: "Cost", value: money(salesTotals.cost), tone: "info" as const },
            { label: "Profit", value: money(salesTotals.profit), tone: "success" as const },
            { label: "Units sold", value: String(salesTotals.qty), tone: "warning" as const },
          ],
        };
      }
      case "product_sales":
      case "customer_sales":
      case "vehicle_sales":
      case "brand_sales":
      case "category_sales": {
        const grouped =
          report === "product_sales"
            ? groupLines(
                lines,
                (l) => l.productId ?? l.productName,
                (k) => {
                  const p = data.products.find((x) => x.id === k);
                  return p ? { label: p.name, hint: p.sku } : { label: k };
                },
              )
            : report === "customer_sales"
              ? groupLines(
                  lines,
                  (l) => l.customerId,
                  (k) => ({ label: nameOf(data.customers, k, "Walk-in") }),
                )
              : report === "vehicle_sales"
                ? groupLines(
                    lines,
                    (l) => l.vehicleId,
                    (k) => {
                      const v = data.vehicles.find((x) => x.id === k);
                      return v ? { label: v.name, hint: v.registration_no ?? "" } : { label: "No vehicle" };
                    },
                  )
                : report === "brand_sales"
                  ? groupLines(
                      lines,
                      (l) => l.brandId,
                      (k) => ({ label: nameOf(data.brands, k, "Unbranded") }),
                    )
                  : groupLines(
                      lines,
                      (l) => l.categoryId,
                      (k) => ({ label: nameOf(data.categories, k, "Uncategorised") }),
                    );
        return {
          columns: groupColumns,
          rows: groupToRows(grouped),
          chart: grouped.slice(0, 12).map((g) => ({
            label: g.label,
            revenue: g.revenue,
            cost: g.cost,
            profit: g.profit,
          })),
          chartKeys: ["revenue", "profit"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 1,
          cards: [
            { label: "Revenue", value: money(salesTotals.revenue), tone: "brand" as const },
            { label: "Profit", value: money(salesTotals.profit), tone: "success" as const },
            { label: "Units", value: String(salesTotals.qty), tone: "info" as const },
            { label: "Records", value: String(grouped.length), tone: "warning" as const },
          ],
        };
      }
      case "gross_profit": {
        const s = seriesBy(lines, "day");
        const grouped = groupLines(
          lines,
          (l) => l.productId ?? l.productName,
          (k) => {
            const p = data.products.find((x) => x.id === k);
            return p ? { label: p.name, hint: p.sku } : { label: k };
          },
        );
        const margin = salesTotals.revenue ? (salesTotals.profit / salesTotals.revenue) * 100 : 0;
        return {
          columns: ["Name", "Qty", "Invoices", "Revenue", "Cost", "Profit", "Margin"],
          rows: grouped.map((r) => ({
            id: r.key,
            cells: [
              r.label + (r.hint ? ` (${r.hint})` : ""),
              r.qty,
              r.invoices,
              r.revenue,
              r.cost,
              r.profit,
              r.revenue ? `${((r.profit / r.revenue) * 100).toFixed(1)}%` : "0%",
            ],
            raw: {
              name: r.label,
              qty: r.qty,
              invoices: r.invoices,
              revenue: r.revenue,
              cost: r.cost,
              profit: r.profit,
            },
          })),
          chart: s,
          chartKeys: ["revenue", "cost", "profit"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 1,
          cards: [
            { label: "Revenue", value: money(salesTotals.revenue), tone: "brand" as const },
            { label: "Cost of goods", value: money(salesTotals.cost), tone: "info" as const },
            { label: "Gross profit", value: money(salesTotals.profit), tone: "success" as const },
            { label: "Margin", value: `${margin.toFixed(1)}%`, tone: "warning" as const },
          ],
        };
      }
      case "net_profit": {
        const s = seriesBy(lines, "month").map((p) => ({
          ...p,
          cost: p.cost,
          profit:
            p.profit -
            expensesInRange
              .filter((e) => e.expense_date.slice(0, 7) === p.label)
              .reduce((sum, e) => sum + num(e.amount), 0),
        }));
        const net = salesTotals.profit - expenseTotal;
        return {
          columns: ["Period", "Revenue", "Cost", "Expenses", "Net profit"],
          rows: seriesBy(lines, "month").map((p) => {
            const exp = expensesInRange
              .filter((e) => e.expense_date.slice(0, 7) === p.label)
              .reduce((sum, e) => sum + num(e.amount), 0);
            return {
              id: p.label,
              cells: [p.label, p.revenue, p.cost, exp, p.profit - exp],
              raw: { period: p.label, revenue: p.revenue, cost: p.cost, expenses: exp, net: p.profit - exp },
            };
          }),
          chart: s,
          chartKeys: ["revenue", "cost", "profit"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 1,
          cards: [
            { label: "Gross profit", value: money(salesTotals.profit), tone: "brand" as const },
            { label: "Expenses", value: money(expenseTotal), tone: "danger" as const },
            { label: "Net profit", value: money(net), tone: net >= 0 ? ("success" as const) : ("danger" as const) },
            { label: "Tax collected", value: money(tax), tone: "info" as const },
          ],
        };
      }
      case "purchases": {
        const rows: TableRowData[] = purchasesInRange.map((p) => ({
          id: p.id,
          cells: [
            p.purchase_no,
            formatDate(p.purchase_date),
            nameOf(data.suppliers, p.supplier_id),
            num(p.total),
            num(p.paid),
            num(p.due),
          ],
          raw: {
            purchase: p.purchase_no,
            date: p.purchase_date,
            supplier: nameOf(data.suppliers, p.supplier_id),
            total: num(p.total),
            paid: num(p.paid),
            due: num(p.due),
          },
        }));
        const byMonth = new Map<string, number>();
        purchasesInRange.forEach((p) =>
          byMonth.set(p.purchase_date.slice(0, 7), (byMonth.get(p.purchase_date.slice(0, 7)) ?? 0) + num(p.total)),
        );
        return {
          columns: ["Purchase", "Date", "Supplier", "Total", "Paid", "Due"],
          rows,
          chart: [...byMonth.entries()]
            .sort()
            .map(([label, v]) => ({ label, revenue: v, cost: v, profit: 0 })),
          chartKeys: ["revenue"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 3,
          cards: [
            {
              label: "Purchases",
              value: money(purchasesInRange.reduce((s2, p) => s2 + num(p.total), 0)),
              tone: "brand" as const,
            },
            { label: "Orders", value: String(purchasesInRange.length), tone: "info" as const },
            {
              label: "Paid",
              value: money(purchasesInRange.reduce((s2, p) => s2 + num(p.paid), 0)),
              tone: "success" as const,
            },
            {
              label: "Due",
              value: money(purchasesInRange.reduce((s2, p) => s2 + num(p.due), 0)),
              tone: "warning" as const,
            },
          ],
        };
      }
      case "suppliers":
      case "supplier_due": {
        const map = new Map<string, { total: number; paid: number; due: number; orders: number }>();
        purchasesInRange.forEach((p) => {
          const k = p.supplier_id ?? "—";
          const cur = map.get(k) ?? { total: 0, paid: 0, due: 0, orders: 0 };
          cur.total += num(p.total);
          cur.paid += num(p.paid);
          cur.due += num(p.due);
          cur.orders += 1;
          map.set(k, cur);
        });
        let rows = [...map.entries()].map(([k, v]) => ({
          id: k,
          cells: [nameOf(data.suppliers, k), v.orders, v.total, v.paid, v.due],
          raw: { supplier: nameOf(data.suppliers, k), orders: v.orders, total: v.total, paid: v.paid, due: v.due },
        }));
        if (report === "supplier_due") rows = rows.filter((r) => num(r.raw["due"]) > 0);
        return {
          columns: ["Supplier", "Orders", "Total", "Paid", "Due"],
          rows,
          chart: rows.slice(0, 12).map((r) => ({
            label: String(r.raw["supplier"]),
            revenue: num(r.raw["total"]),
            cost: num(r.raw["paid"]),
            profit: num(r.raw["due"]),
          })),
          chartKeys: ["revenue", "profit"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 1,
          cards: [
            { label: "Suppliers", value: String(rows.length), tone: "brand" as const },
            {
              label: "Purchased",
              value: money(rows.reduce((s2, r) => s2 + num(r.raw["total"]), 0)),
              tone: "info" as const,
            },
            {
              label: "Paid",
              value: money(rows.reduce((s2, r) => s2 + num(r.raw["paid"]), 0)),
              tone: "success" as const,
            },
            {
              label: "Outstanding",
              value: money(rows.reduce((s2, r) => s2 + num(r.raw["due"]), 0)),
              tone: "warning" as const,
            },
          ],
        };
      }
      case "customer_due": {
        const map = new Map<string, { total: number; paid: number; due: number; invoices: number }>();
        filteredInvoices.forEach((i) => {
          const k = i.customer_id ?? "walkin";
          const cur = map.get(k) ?? { total: 0, paid: 0, due: 0, invoices: 0 };
          cur.total += num(i.total);
          cur.paid += num(i.paid);
          cur.due += num(i.due);
          cur.invoices += 1;
          map.set(k, cur);
        });
        const rows = [...map.entries()]
          .map(([k, v]) => ({
            id: k,
            cells: [nameOf(data.customers, k, "Walk-in"), v.invoices, v.total, v.paid, v.due],
            raw: {
              customer: nameOf(data.customers, k, "Walk-in"),
              invoices: v.invoices,
              total: v.total,
              paid: v.paid,
              due: v.due,
            },
          }))
          .filter((r) => num(r.raw["due"]) > 0)
          .sort((a, b) => num(b.raw["due"]) - num(a.raw["due"]));
        return {
          columns: ["Customer", "Invoices", "Total", "Paid", "Due"],
          rows,
          chart: rows.slice(0, 12).map((r) => ({
            label: String(r.raw["customer"]),
            revenue: num(r.raw["total"]),
            cost: num(r.raw["paid"]),
            profit: num(r.raw["due"]),
          })),
          chartKeys: ["revenue", "profit"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 1,
          cards: [
            { label: "Customers with due", value: String(rows.length), tone: "brand" as const },
            { label: "Billed", value: money(rows.reduce((s2, r) => s2 + num(r.raw["total"]), 0)), tone: "info" as const },
            {
              label: "Received",
              value: money(rows.reduce((s2, r) => s2 + num(r.raw["paid"]), 0)),
              tone: "success" as const,
            },
            {
              label: "Outstanding",
              value: money(rows.reduce((s2, r) => s2 + num(r.raw["due"]), 0)),
              tone: "danger" as const,
            },
          ],
        };
      }
      case "expenses": {
        const rows = expensesInRange.map((e) => ({
          id: e.id,
          cells: [
            e.title,
            formatDate(e.expense_date),
            nameOf(data.expenseCategories, e.category_id, "Uncategorised"),
            e.method ?? "—",
            num(e.amount),
          ],
          raw: {
            title: e.title,
            date: e.expense_date,
            category: nameOf(data.expenseCategories, e.category_id, "Uncategorised"),
            method: e.method ?? "",
            amount: num(e.amount),
          },
        }));
        const byMonth = new Map<string, number>();
        expensesInRange.forEach((e) =>
          byMonth.set(e.expense_date.slice(0, 7), (byMonth.get(e.expense_date.slice(0, 7)) ?? 0) + num(e.amount)),
        );
        return {
          columns: ["Title", "Date", "Category", "Method", "Amount"],
          rows,
          chart: [...byMonth.entries()].sort().map(([label, v]) => ({ label, revenue: v, cost: 0, profit: 0 })),
          chartKeys: ["revenue"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 4,
          cards: [
            { label: "Total expenses", value: money(expenseTotal), tone: "danger" as const },
            { label: "Entries", value: String(expensesInRange.length), tone: "info" as const },
            {
              label: "Average",
              value: money(expensesInRange.length ? expenseTotal / expensesInRange.length : 0),
              tone: "warning" as const,
            },
            { label: "Gross profit", value: money(salesTotals.profit), tone: "success" as const },
          ],
        };
      }
      case "bank": {
        const txns = data.bankTxns.filter((t) => dr.key === "all" || inRange(t.txn_date, dr.range));
        const rows = txns.map((t) => ({
          id: t.id,
          cells: [
            formatDate(t.txn_date),
            nameOf(data.bankAccounts, t.bank_account_id),
            t.type,
            t.description ?? "—",
            num(t.amount),
          ],
          raw: {
            date: t.txn_date,
            account: nameOf(data.bankAccounts, t.bank_account_id),
            type: t.type,
            description: t.description ?? "",
            amount: num(t.amount),
          },
        }));
        const credit = txns.filter((t) => t.type === "credit").reduce((s2, t) => s2 + num(t.amount), 0);
        const debit = txns.filter((t) => t.type === "debit").reduce((s2, t) => s2 + num(t.amount), 0);
        const byMonth = new Map<string, { in: number; out: number }>();
        txns.forEach((t) => {
          const k = t.txn_date.slice(0, 7);
          const cur = byMonth.get(k) ?? { in: 0, out: 0 };
          if (t.type === "credit") cur.in += num(t.amount);
          else cur.out += num(t.amount);
          byMonth.set(k, cur);
        });
        return {
          columns: ["Date", "Account", "Type", "Description", "Amount"],
          rows,
          chart: [...byMonth.entries()]
            .sort()
            .map(([label, v]) => ({ label, revenue: v.in, cost: v.out, profit: v.in - v.out })),
          chartKeys: ["revenue", "cost", "profit"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 4,
          cards: [
            { label: "Money in", value: money(credit), tone: "success" as const },
            { label: "Money out", value: money(debit), tone: "danger" as const },
            { label: "Net movement", value: money(credit - debit), tone: "brand" as const },
            { label: "Transactions", value: String(txns.length), tone: "info" as const },
          ],
        };
      }
      case "ledger":
      default: {
        const entries = data.ledger.filter((l) => {
          if (dr.key !== "all" && !inRange(l.entry_date, dr.range)) return false;
          if (customerIds.length && !(l.kind === "customer" && customerIds.includes(l.party_id))) return false;
          if (supplierIds.length && !(l.kind === "supplier" && supplierIds.includes(l.party_id))) return false;
          return true;
        });
        const rows = entries.map((l) => ({
          id: l.id,
          cells: [
            formatDate(l.entry_date),
            l.kind === "customer" ? nameOf(data.customers, l.party_id) : nameOf(data.suppliers, l.party_id),
            l.kind,
            l.description ?? l.reference ?? "—",
            l.debit,
            l.credit,
          ],
          raw: {
            date: l.entry_date,
            party: l.kind === "customer" ? nameOf(data.customers, l.party_id) : nameOf(data.suppliers, l.party_id),
            kind: l.kind,
            description: l.description ?? "",
            debit: l.debit,
            credit: l.credit,
          },
        }));
        const byMonth = new Map<string, { d: number; c: number }>();
        entries.forEach((l) => {
          const k = l.entry_date.slice(0, 7);
          const cur = byMonth.get(k) ?? { d: 0, c: 0 };
          cur.d += l.debit;
          cur.c += l.credit;
          byMonth.set(k, cur);
        });
        return {
          columns: ["Date", "Party", "Type", "Description", "Debit", "Credit"],
          rows,
          chart: [...byMonth.entries()]
            .sort()
            .map(([label, v]) => ({ label, revenue: v.d, cost: v.c, profit: v.d - v.c })),
          chartKeys: ["revenue", "cost"] as ("revenue" | "cost" | "profit")[],
          numericFrom: 4,
          cards: [
            { label: "Entries", value: String(entries.length), tone: "brand" as const },
            { label: "Debit", value: money(entries.reduce((s2, l) => s2 + l.debit, 0)), tone: "info" as const },
            { label: "Credit", value: money(entries.reduce((s2, l) => s2 + l.credit, 0)), tone: "success" as const },
            {
              label: "Balance",
              value: money(entries.reduce((s2, l) => s2 + l.debit - l.credit, 0)),
              tone: "warning" as const,
            },
          ],
        };
      }
    }
  }, [data, report, lines, filteredInvoices, dr.key, dr.range, supplierIds, customerIds]);

  /* ---------------- search + sort + paging ---------------- */
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? built.rows.filter((r) => r.cells.some((c) => String(c).toLowerCase().includes(q)))
      : built.rows;
    const idx = built.numericFrom;
    return [...list].sort((a, b) => {
      const av = a.cells[idx];
      const bv = b.cells[idx];
      if (typeof av === "number" && typeof bv === "number") return sortDesc ? bv - av : av - bv;
      return sortDesc ? String(bv).localeCompare(String(av)) : String(av).localeCompare(String(bv));
    });
  }, [built, search, sortDesc]);

  const selection = useSelection(rows);
  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function exportRows(list: TableRowData[]) {
    const keys = Object.keys(list[0]?.raw ?? {});
    downloadCsv(
      `report-${report}`,
      list,
      keys.map((k) => ({ key: k, label: k, value: (r: TableRowData) => r.raw[k] ?? "" })),
    );
  }

  const activeFilters =
    (customerIds.length ? 1 : 0) +
    (productIds.length ? 1 : 0) +
    (brandIds.length ? 1 : 0) +
    (categoryIds.length ? 1 : 0) +
    (vehicleIds.length ? 1 : 0) +
    (supplierIds.length ? 1 : 0) +
    (userIds.length ? 1 : 0) +
    (payStatus !== "all" ? 1 : 0) +
    (dr.key === "all" ? 0 : 1);

  function resetFilters() {
    setCustomerIds([]);
    setProductIds([]);
    setBrandIds([]);
    setCategoryIds([]);
    setVehicleIds([]);
    setSupplierIds([]);
    setUserIds([]);
    setPayStatus("all");
    dr.setKey("all");
    setPage(1);
  }

  if (!can("reports", "view")) return <NoAccess module="Reports" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        subtitle="Every report with live summary cards, charts, filters and exports"
        icon={BarChart3}
        actions={
          <>
            <Select
              value={report}
              onValueChange={(v) => {
                setReport(v as ReportKey);
                setPage(1);
                selection.clear();
              }}
            >
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REPORTS.map((r) => (
                  <SelectItem key={r.key} value={r.key}>
                    {r.group} · {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {can("reports", "export") ? (
              <Button variant="outline" onClick={() => exportRows(rows)}>
                <Download className="mr-2 size-4" /> Export
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => printElement("report-print", meta.label)}>
              <Printer className="mr-2 size-4" /> Print
            </Button>
          </>
        }
      />

      <FilterBar activeCount={activeFilters} onReset={resetFilters}>
        <DateRangeFilter state={dr} />
        <MultiSelect
          label="Customer"
          options={(data?.customers ?? []).map((c) => ({
            value: c.id,
            label: c.name,
            hint: [c.phone, c.code].filter(Boolean).join(" · "),
          }))}
          selected={customerIds}
          onChange={(v) => {
            setCustomerIds(v);
            setPage(1);
          }}
        />
        <MultiSelect
          label="Product"
          options={(data?.products ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.sku }))}
          selected={productIds}
          onChange={(v) => {
            setProductIds(v);
            setPage(1);
          }}
        />
        <MultiSelect
          label="Brand"
          options={(data?.brands ?? []).map((b) => ({ value: b.id, label: b.name }))}
          selected={brandIds}
          onChange={setBrandIds}
        />
        <MultiSelect
          label="Category"
          options={(data?.categories ?? []).map((c) => ({ value: c.id, label: c.name }))}
          selected={categoryIds}
          onChange={setCategoryIds}
        />
        <MultiSelect
          label="Vehicle"
          options={(data?.vehicles ?? []).map((v) => ({ value: v.id, label: v.name, hint: v.registration_no ?? "" }))}
          selected={vehicleIds}
          onChange={setVehicleIds}
        />
        <MultiSelect
          label="Supplier"
          options={(data?.suppliers ?? []).map((s) => ({ value: s.id, label: s.name }))}
          selected={supplierIds}
          onChange={setSupplierIds}
        />
        <MultiSelect
          label="User"
          options={(data?.users ?? []).map((u) => ({ value: u.id, label: u.name }))}
          selected={userIds}
          onChange={setUserIds}
        />
        <Select value={payStatus} onValueChange={setPayStatus}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Payment: All</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
            <SelectItem value="partial">Partially paid</SelectItem>
            <SelectItem value="due">Due</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <div id="report-print" className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {built.cards.map((c) => (
            <StatCard key={c.label} label={c.label} value={c.value} tone={c.tone} loading={isLoading} />
          ))}
        </div>

        <SectionCard title={`${meta.label} — trend`} description="Chart reacts to every filter above">
          {isLoading ? (
            <div className="h-[300px] animate-pulse rounded-xl bg-muted/40" />
          ) : built.chart.length === 0 ? (
            <EmptyState title="No data in range" description="Adjust the filters to see the chart." />
          ) : (
            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={built.chart} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART_COLORS.revenue} stopOpacity={0.5} />
                      <stop offset="100%" stopColor={CHART_COLORS.revenue} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 11 }} width={70} tickFormatter={(v: number) => money(v)} />
                  <Tooltip
                    formatter={(v: number | string) => money(Number(v))}
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 12,
                    }}
                  />
                  <Legend />
                  {built.chartKeys.includes("revenue") ? (
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke={CHART_COLORS.revenue}
                      fill="url(#gRev)"
                      strokeWidth={2}
                    />
                  ) : null}
                  {built.chartKeys.includes("cost") ? (
                    <Bar dataKey="cost" name="Cost" fill={CHART_COLORS.cost} radius={[6, 6, 0, 0]} barSize={18} />
                  ) : null}
                  {built.chartKeys.includes("profit") ? (
                    <Line
                      type="monotone"
                      dataKey="profit"
                      name="Profit"
                      stroke={CHART_COLORS.profit}
                      strokeWidth={2}
                      dot={false}
                    />
                  ) : null}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title={`${meta.label} — details (${rows.length})`}
          bodyClassName="p-0"
          actions={
            <div className="flex items-center gap-2">
              <SearchInput
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                placeholder="Search report…"
              />
              <Button variant="outline" size="sm" onClick={() => setSortDesc((d) => !d)}>
                <ArrowUpDown className="mr-1.5 size-4" /> {sortDesc ? "High → low" : "Low → high"}
              </Button>
            </div>
          }
        >
          {isLoading ? (
            <TableSkeleton rows={6} cols={5} />
          ) : rows.length === 0 ? (
            <EmptyState title="Nothing to show" description="No records match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <SelectAllBox selection={selection} rows={paged} />
                    </TableHead>
                    {built.columns.map((c, i) => (
                      <TableHead key={c} className={i >= built.numericFrom ? "text-right" : undefined}>
                        {c}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.map((r) => (
                    <TableRow key={r.id} data-state={selection.has(r.id) ? "selected" : undefined}>
                      <TableCell>
                        <RowBox selection={selection} id={r.id} />
                      </TableCell>
                      {r.cells.map((c, i) => (
                        <TableCell
                          key={`${r.id}-${i}`}
                          className={i >= built.numericFrom ? "num text-right" : i === 0 ? "font-medium" : ""}
                        >
                          {typeof c === "number" && i >= built.numericFrom
                            ? built.columns[i]?.match(/qty|units|invoices|orders|entries/i)
                              ? num(c)
                              : money(c)
                            : c}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pager page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} />
            </div>
          )}
        </SectionCard>
      </div>

      <BulkBar
        count={selection.count}
        onClear={selection.clear}
        selectAllFiltered={{ total: rows.length, onSelectAll: () => selection.toggleMany(rows, true) }}
        actions={[
          {
            label: "Export CSV",
            icon: <Download className="size-4" />,
            hidden: !can("reports", "export"),
            onClick: () => exportRows(selection.selectedRows),
          },
          {
            label: "Download",
            icon: <Download className="size-4" />,
            hidden: !can("reports", "export"),
            onClick: () => exportRows(selection.selectedRows),
          },
          {
            label: "Print",
            icon: <Printer className="size-4" />,
            onClick: () => printElement("report-print", meta.label),
          },
        ]}
      />
    </div>
  );
}
