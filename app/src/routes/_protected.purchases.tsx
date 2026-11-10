import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import {
  PageHeader,
  SearchInput,
  SectionCard,
  TableSkeleton,
  EmptyState,
  ConfirmDialog,
  NoAccess,
  StatCard,
  StatusPill,
  Pager,
} from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { ShoppingCart, Plus, Trash2, Download, Eye } from "lucide-react";
import { downloadCsv } from "@/lib/export";
import { money, num, formatDate, toISODate } from "@/lib/format";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";

export const Route = createFileRoute("/_protected/purchases")({
  head: () => ({
    meta: [
      { title: "Purchases — AutoParts POS" },
      { name: "description", content: "Record stock purchases from suppliers and keep inventory and payables in sync." },
      { property: "og:title", content: "Purchases — AutoParts POS" },
      { property: "og:description", content: "Record stock purchases and keep inventory and payables in sync." },
    ],
  }),
  component: PurchasesPage,
});

interface Purchase {
  id: string;
  purchase_no: string;
  supplier_id: string | null;
  purchase_date: string;
  reference: string | null;
  subtotal: number;
  discount: number;
  tax_amount: number;
  total: number;
  paid: number;
  due: number;
  status: string;
  payment_status: string;
}

interface Line {
  product_id: string;
  name: string;
  quantity: number;
  cost_price: number;
  tax_rate: number;
}

const PAGE_SIZE = 12;

function PurchasesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<Purchase | null>(null);
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);

  const [supplierId, setSupplierId] = useState("");
  const [date, setDate] = useState(toISODate(new Date()));
  const [reference, setReference] = useState("");
  const [discount, setDiscount] = useState("0");
  const [paid, setPaid] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [pick, setPick] = useState("");

  const purchases = useQuery({
    queryKey: ["purchases"],
    queryFn: async () => {
      const { data, error } = await api.from("purchases").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as Purchase[];
    },
  });
  const suppliers = useQuery({
    queryKey: ["suppliers"],
    queryFn: async () => (await api.from("suppliers").select("id,name,code").order("name")).data ?? [],
  });
  const products = useQuery({
    queryKey: ["products"],
    queryFn: async () => (await api.from("products").select("id,name,sku,cost_price").order("name")).data ?? [],
  });
  const items = useQuery({
    queryKey: ["purchase_items", view?.id],
    enabled: !!view,
    queryFn: async () => (await api.from("purchase_items").select("*").eq("purchase_id", view!.id)).data ?? [],
  });

  const supName = (id: string | null) => suppliers.data?.find((s) => s.id === id)?.name ?? "—";
  const prodName = (id: string) => products.data?.find((p) => p.id === id)?.name ?? id;

  const all = purchases.data ?? [];
  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return all.filter((p) => !q || p.purchase_no.toLowerCase().includes(q) || supName(p.supplier_id).toLowerCase().includes(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, search, suppliers.data]);
  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selection = useSelection(rows);
  const spend = all.filter((p) => p.status !== "cancelled").reduce((s, p) => s + num(p.total), 0);
  const payable = all.filter((p) => p.status !== "cancelled").reduce((s, p) => s + num(p.due), 0);

  const subtotal = lines.reduce((s, l) => s + l.quantity * l.cost_price, 0);
  const taxTotal = lines.reduce((s, l) => s + (l.quantity * l.cost_price * l.tax_rate) / 100, 0);
  const total = Math.max(subtotal - num(discount) + taxTotal, 0);

  const create = useMutation({
    mutationFn: async () => {
      if (lines.length === 0) throw new Error("Add at least one item");
      const { error } = await api.rpc("create_purchase", {
        payload: {
          supplier_id: supplierId || null,
          purchase_date: date,
          reference: reference || null,
          discount: num(discount),
          paid: num(paid),
          method: "cash",
          bank_account_id: null,
          notes: notes || null,
          items: lines.map((l) => ({
            product_id: l.product_id,
            quantity: l.quantity,
            cost_price: l.cost_price,
            tax_rate: l.tax_rate,
          })),
        },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Purchase recorded and stock updated");
      setOpen(false);
      setLines([]);
      setPaid("0");
      setDiscount("0");
      setReference("");
      setNotes("");
      void qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) {
        const { error } = await api.rpc("cancel_purchase", {
          _purchase_id: id,
          _reason: "Cancelled from purchases module",
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Purchase(s) cancelled and balances reversed");
      selection.clear();
      void qc.invalidateQueries({ queryKey: ["purchases"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const csvColumns = [
    { key: "no", label: "Purchase", value: (r: Purchase) => r.purchase_no },
    { key: "date", label: "Date", value: (r: Purchase) => r.purchase_date },
    { key: "supplier", label: "Supplier", value: (r: Purchase) => supName(r.supplier_id) },
    { key: "total", label: "Total", value: (r: Purchase) => r.total },
    { key: "due", label: "Due", value: (r: Purchase) => r.due },
  ];

  if (!can("purchases", "view")) return <NoAccess module="Purchases" />;

  function addPick() {
    const p = products.data?.find((x) => x.id === pick);
    if (!p) return;
    if (lines.some((l) => l.product_id === p.id)) return;
    setLines([...lines, { product_id: p.id, name: p.name, quantity: 1, cost_price: num(p.cost_price), tax_rate: 0 }]);
    setPick("");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        subtitle="Stock coming in from your suppliers"
        icon={ShoppingCart}
        actions={
          <>
            {can("purchases", "export") ? (
              <Button
                variant="outline"
                onClick={() =>
                  downloadCsv("purchases", rows, [
                    { key: "no", label: "Purchase", value: (r) => r.purchase_no },
                    { key: "date", label: "Date", value: (r) => r.purchase_date },
                    { key: "supplier", label: "Supplier", value: (r) => supName(r.supplier_id) },
                    { key: "total", label: "Total", value: (r) => r.total },
                    { key: "due", label: "Due", value: (r) => r.due },
                  ])
                }
              >
                <Download className="mr-2 size-4" /> Export
              </Button>
            ) : null}
            {can("purchases", "create") ? (
              <Button onClick={() => setOpen(true)}>
                <Plus className="mr-2 size-4" /> New Purchase
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Purchases" value={all.length} icon={ShoppingCart} tone="brand" loading={purchases.isLoading} />
        <StatCard label="Total spend" value={money(spend)} tone="info" loading={purchases.isLoading} />
        <StatCard label="Payable" value={money(payable)} tone="danger" loading={purchases.isLoading} />
      </div>

      <SectionCard
        title={`${rows.length} purchase${rows.length === 1 ? "" : "s"}`}
        bodyClassName="p-0"
        actions={
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search purchase no, supplier…"
          />
        }
      >
        {purchases.isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : rows.length === 0 ? (
          <EmptyState title="No purchases yet" description="Record your first stock purchase." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <SelectAllBox selection={selection} rows={paged} />
                  </TableHead>
                  <TableHead>Purchase</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((p) => (
                  <TableRow key={p.id} data-state={selection.has(p.id) ? "selected" : undefined}>
                    <TableCell>
                      <RowBox selection={selection} id={p.id} />
                    </TableCell>
                    <TableCell>
                      <div className="num font-medium">{p.purchase_no}</div>
                      <div className="text-xs text-muted-foreground">{formatDate(p.purchase_date)}</div>
                    </TableCell>
                    <TableCell className="text-sm">{supName(p.supplier_id)}</TableCell>
                    <TableCell className="num text-right font-medium">{money(p.total)}</TableCell>
                    <TableCell className="num text-right">{money(p.due)}</TableCell>
                    <TableCell>
                      <StatusPill status={p.payment_status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => setView(p)} title="View">
                        <Eye className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} />
          </div>
        )}
      </SectionCard>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>New purchase</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Supplier</Label>
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select supplier" />
                </SelectTrigger>
                <SelectContent>
                  {(suppliers.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Bill reference</Label>
              <Input value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
          </div>

          <div className="mt-2 space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-52 flex-1 space-y-2">
                <Label>Add product</Label>
                <Select value={pick} onValueChange={setPick}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select product" />
                  </SelectTrigger>
                  <SelectContent>
                    {(products.data ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button variant="outline" onClick={addPick} disabled={!pick}>
                <Plus className="mr-2 size-4" /> Add
              </Button>
            </div>

            {lines.length === 0 ? (
              <EmptyState title="No items yet" description="Pick products to add to this purchase." />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="w-24">Qty</TableHead>
                      <TableHead className="w-28">Cost</TableHead>
                      <TableHead className="w-24">Tax %</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.map((l, idx) => (
                      <TableRow key={l.product_id}>
                        <TableCell className="text-sm">{l.name}</TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={l.quantity}
                            onChange={(e) =>
                              setLines(lines.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) || 0 } : x)))
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={l.cost_price}
                            onChange={(e) =>
                              setLines(lines.map((x, i) => (i === idx ? { ...x, cost_price: Number(e.target.value) || 0 } : x)))
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={l.tax_rate}
                            onChange={(e) =>
                              setLines(lines.map((x, i) => (i === idx ? { ...x, tax_rate: Number(e.target.value) || 0 } : x)))
                            }
                          />
                        </TableCell>
                        <TableCell className="num text-right">
                          {money(l.quantity * l.cost_price * (1 + l.tax_rate / 100))}
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={() => setLines(lines.filter((_, i) => i !== idx))}>
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Discount</Label>
              <Input type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Paid now</Label>
              <Input type="number" value={paid} onChange={(e) => setPaid(e.target.value)} />
            </div>
            <div className="space-y-2 sm:col-span-3">
              <Label>Notes</Label>
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>

          <div className="rounded-xl bg-secondary/60 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="num">{money(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Tax</span>
              <span className="num">{money(taxTotal)}</span>
            </div>
            <div className="mt-1 flex justify-between border-t border-border pt-2 font-semibold">
              <span>Total</span>
              <span className="num text-primary">{money(total)}</span>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>
              Save purchase
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Purchase {view?.purchase_no}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              {supName(view?.supplier_id ?? null)} • {formatDate(view?.purchase_date)}
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(items.data ?? []).map((it) => (
                  <TableRow key={it.id}>
                    <TableCell>{prodName(it.product_id)}</TableCell>
                    <TableCell className="num text-right">{it.quantity}</TableCell>
                    <TableCell className="num text-right">{money(it.cost_price)}</TableCell>
                    <TableCell className="num text-right">{money(it.line_total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="ml-auto max-w-xs space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Total</span>
                <span className="num">{money(view?.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Paid</span>
                <span className="num">{money(view?.paid)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Due</span>
                <span className="num">{money(view?.due)}</span>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <BulkBar
        count={selection.count}
        onClear={selection.clear}
        selectAllFiltered={{ total: rows.length, onSelectAll: () => selection.toggleMany(rows, true) }}
        actions={[
          {
            label: "Export CSV",
            icon: <Download className="size-4" />,
            hidden: !can("purchases", "export"),
            onClick: () => downloadCsv("purchases", selection.selectedRows, csvColumns),
          },
          {
            label: "Download",
            icon: <Download className="size-4" />,
            hidden: !can("purchases", "export"),
            onClick: () => downloadCsv("purchases-selected", selection.selectedRows, csvColumns),
          },
          {
            label: "Cancel",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !can("purchases", "delete"),
            onClick: () => setDeleteIds(selection.ids),
          },
        ]}
      />

      <ConfirmDialog
        open={!!deleteIds}
        onOpenChange={(o) => !o && setDeleteIds(null)}
        title={`Cancel ${deleteIds?.length ?? 0} purchase(s)?`}
        description="Stock and supplier balances will be reversed. Cancelled purchases remain in the audit history."
        confirmLabel="Cancel purchases"
        onConfirm={() => {
          if (deleteIds) remove.mutate(deleteIds);
          setDeleteIds(null);
        }}
      />
    </div>
  );
}
