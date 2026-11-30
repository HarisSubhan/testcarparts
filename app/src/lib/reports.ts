import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { num } from "./format";
import { monthKey } from "./date-range";

/* ------------------------------------------------------------------ */
/* Raw types                                                           */
/* ------------------------------------------------------------------ */
export interface RInvoice {
  id: string;
  invoice_no: string;
  invoice_date: string;
  customer_id: string | null;
  vehicle_id: string | null;
  user_id: string | null;
  subtotal: number;
  discount: number;
  tax_amount: number;
  total: number;
  paid: number;
  due: number;
  status: string;
  payment_status: string;
}
export interface RItem {
  invoice_id: string;
  product_id: string | null;
  product_name: string;
  sku: string | null;
  quantity: number;
  sale_price: number;
  discount: number;
  tax_amount: number;
  line_total: number;
}
export interface RProduct {
  id: string;
  name: string;
  sku: string;
  brand_id: string | null;
  category_id: string | null;
  cost_price: number;
  sale_price: number;
  quantity: number;
  alert_level: number;
}
export interface RNamed {
  id: string;
  name: string;
}
export interface RCustomer extends RNamed {
  phone: string | null;
  code: string;
}
export interface RVehicle extends RNamed {
  customer_id: string;
  registration_no: string | null;
}
export interface RPurchase {
  id: string;
  purchase_no: string;
  purchase_date: string;
  supplier_id: string | null;
  subtotal: number;
  discount: number;
  tax_amount: number;
  total: number;
  paid: number;
  due: number;
  status: string;
  payment_status: string;
}
export interface RExpense {
  id: string;
  title: string;
  expense_date: string;
  amount: number;
  category_id: string | null;
  method: string | null;
}
export interface RBankTxn {
  id: string;
  bank_account_id: string;
  txn_date: string;
  type: string;
  amount: number;
  description: string | null;
  reference: string | null;
}
export interface RLedger {
  id: string;
  entry_date: string;
  reference: string | null;
  description: string | null;
  debit: number;
  credit: number;
  party_id: string;
  kind: "customer" | "supplier";
}

/** One invoice line enriched with every dimension the reports filter on. */
export interface SaleLine {
  invoiceId: string;
  invoiceNo: string;
  date: string;
  customerId: string | null;
  vehicleId: string | null;
  userId: string | null;
  paymentStatus: string;
  productId: string | null;
  productName: string;
  sku: string | null;
  brandId: string | null;
  categoryId: string | null;
  qty: number;
  revenue: number;
  discount: number;
  tax: number;
  cost: number;
  profit: number;
}

async function selectAll<T>(table: string, columns: string): Promise<T[]> {
  const { data, error } = await api.from(table as never).select(columns);
  if (error) throw error;
  return (data ?? []) as unknown as T[];
}

/** Single fetch of every dataset the reports need. Filtering happens client-side. */
export function useReportData() {
  return useQuery({
    queryKey: ["report-data"],
    staleTime: 30_000,
    queryFn: async () => {
      const [
        invoices,
        items,
        products,
        brands,
        categories,
        customers,
        vehicles,
        suppliers,
        users,
        purchases,
        expenses,
        expenseCategories,
        bankTxns,
        bankAccounts,
        customerLedger,
        supplierLedger,
      ] = await Promise.all([
        selectAll<RInvoice>(
          "invoices",
          "id,invoice_no,invoice_date,customer_id,vehicle_id,user_id,subtotal,discount,tax_amount,total,paid,due,status,payment_status",
        ),
        selectAll<RItem>(
          "invoice_items",
          "invoice_id,product_id,product_name,sku,quantity,sale_price,discount,tax_amount,line_total",
        ),
        selectAll<RProduct>("products", "id,name,sku,brand_id,category_id,cost_price,sale_price,quantity,alert_level"),
        selectAll<RNamed>("brands", "id,name"),
        selectAll<RNamed>("categories", "id,name"),
        selectAll<RCustomer>("customers", "id,name,phone,code"),
        selectAll<RVehicle>("customer_vehicles", "id,name,customer_id,registration_no"),
        selectAll<RNamed>("suppliers", "id,name"),
        selectAll<{ id: string; username: string; full_name: string | null }>(
          "profiles",
          "id,username,full_name",
        ),
        selectAll<RPurchase>(
          "purchases",
          "id,purchase_no,purchase_date,supplier_id,subtotal,discount,tax_amount,total,paid,due,status,payment_status",
        ),
        selectAll<RExpense>("expenses", "id,title,expense_date,amount,category_id,method"),
        selectAll<RNamed>("expense_categories", "id,name"),
        selectAll<RBankTxn>("bank_transactions", "id,bank_account_id,txn_date,type,amount,description,reference"),
        selectAll<{ id: string; bank_name: string; account_title: string }>(
          "bank_accounts",
          "id,bank_name,account_title",
        ),
        selectAll<{
          id: string;
          customer_id: string;
          entry_date: string;
          reference: string | null;
          description: string | null;
          debit: number;
          credit: number;
        }>("customer_ledger", "id,customer_id,entry_date,reference,description,debit,credit"),
        selectAll<{
          id: string;
          supplier_id: string;
          entry_date: string;
          reference: string | null;
          description: string | null;
          debit: number;
          credit: number;
        }>("supplier_ledger", "id,supplier_id,entry_date,reference,description,debit,credit"),
      ]);

      const invById = new Map(invoices.map((i) => [i.id, i]));
      const prodById = new Map(products.map((p) => [p.id, p]));

      const lines: SaleLine[] = [];
      for (const it of items) {
        const inv = invById.get(it.invoice_id);
        if (!inv || inv.status === "cancelled") continue;
        const p = it.product_id ? prodById.get(it.product_id) : undefined;
        const revenue = num(it.line_total) - num(it.tax_amount);
        const baseCost = num(p?.cost_price ?? 0) * num(it.quantity);
        const discount = num(it.discount);
        const cost = baseCost + discount;
        lines.push({
          invoiceId: inv.id,
          invoiceNo: inv.invoice_no,
          date: inv.invoice_date,
          customerId: inv.customer_id,
          vehicleId: inv.vehicle_id,
          userId: inv.user_id,
          paymentStatus: inv.payment_status,
          productId: it.product_id,
          productName: it.product_name,
          sku: it.sku,
          brandId: p?.brand_id ?? null,
          categoryId: p?.category_id ?? null,
          qty: num(it.quantity),
          revenue,
          discount: num(it.discount),
          tax: num(it.tax_amount),
          cost,
          profit: revenue - cost,
        });
      }

      const ledger: RLedger[] = [
        ...customerLedger.map((l) => ({
          id: l.id,
          entry_date: l.entry_date,
          reference: l.reference,
          description: l.description,
          debit: num(l.debit),
          credit: num(l.credit),
          party_id: l.customer_id,
          kind: "customer" as const,
        })),
        ...supplierLedger.map((l) => ({
          id: l.id,
          entry_date: l.entry_date,
          reference: l.reference,
          description: l.description,
          debit: num(l.debit),
          credit: num(l.credit),
          party_id: l.supplier_id,
          kind: "supplier" as const,
        })),
      ];

      return {
        invoices,
        items,
        lines,
        products,
        brands,
        categories,
        customers,
        vehicles,
        suppliers,
        users: users.map((u) => ({ id: u.id, name: u.full_name || u.username })),
        purchases,
        expenses,
        expenseCategories,
        bankTxns,
        bankAccounts: bankAccounts.map((b) => ({ id: b.id, name: `${b.bank_name} — ${b.account_title}` })),
        ledger,
      };
    },
  });
}

export type ReportData = NonNullable<ReturnType<typeof useReportData>["data"]>;

/* ------------------------------------------------------------------ */
/* Aggregation helpers                                                 */
/* ------------------------------------------------------------------ */
export interface GroupRow {
  key: string;
  label: string;
  hint?: string;
  qty: number;
  revenue: number;
  cost: number;
  profit: number;
  invoices: number;
}

export function groupLines(
  lines: SaleLine[],
  keyOf: (l: SaleLine) => string | null,
  labelOf: (key: string) => { label: string; hint?: string },
): GroupRow[] {
  const map = new Map<string, GroupRow & { invSet: Set<string> }>();
  for (const l of lines) {
    const key = keyOf(l) ?? "—";
    let row = map.get(key);
    if (!row) {
      const meta = labelOf(key);
      row = {
        key,
        label: meta.label,
        qty: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
        invoices: 0,
        invSet: new Set<string>(),
      };
      if (meta.hint !== undefined) row.hint = meta.hint;
      map.set(key, row);
    }
    row.qty += l.qty;
    row.revenue += l.revenue;
    row.cost += l.cost;
    row.profit += l.profit;
    row.invSet.add(l.invoiceId);
  }
  return [...map.values()]
    .map(({ invSet, ...r }) => ({ ...r, invoices: invSet.size }))
    .sort((a, b) => b.revenue - a.revenue);
}

export interface SeriesPoint {
  label: string;
  revenue: number;
  cost: number;
  profit: number;
  qty: number;
}

export function seriesBy(lines: SaleLine[], bucket: "day" | "month" | "year"): SeriesPoint[] {
  const map = new Map<string, SeriesPoint>();
  for (const l of lines) {
    const key = bucket === "day" ? l.date : bucket === "month" ? monthKey(l.date) : l.date.slice(0, 4);
    const cur = map.get(key) ?? { label: key, revenue: 0, cost: 0, profit: 0, qty: 0 };
    cur.revenue += l.revenue;
    cur.cost += l.cost;
    cur.profit += l.profit;
    cur.qty += l.qty;
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
}
