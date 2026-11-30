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
  NoAccess,
  StatCard,
  StatusPill,
  Pager,
  ConfirmDialog,
} from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { ReceiptText, Eye, Printer, Ban, Download, Banknote, FileDown, Trash2 } from "lucide-react";
import { downloadCsv, printElement } from "@/lib/export";
import { money, num, formatDate, toISODate } from "@/lib/format";
import { useSettings, useInvoiceSettings } from "@/hooks/use-settings";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";
import { downloadInvoicePdf } from "@/lib/invoice-doc";



export const Route = createFileRoute("/_protected/invoices")({
  head: () => ({
    meta: [
      { title: "Invoices — AutoParts POS" },
      { name: "description", content: "Browse, print, settle and cancel spare-part sales invoices." },
      { property: "og:title", content: "Invoices — AutoParts POS" },
      { property: "og:description", content: "Browse, print, settle and cancel spare-part sales invoices." },
    ],
  }),
  component: InvoicesPage,
});

interface Invoice {
  id: string;
  invoice_no: string;
  customer_id: string | null;
  invoice_date: string;
  subtotal: number;
  discount: number;
  tax_amount: number;
  total: number;
  paid: number;
  due: number;
  status: string;
  payment_status: string;
  notes: string | null;
}

interface Item {
  id: string;
  product_name: string;
  sku: string | null;
  quantity: number;
  sale_price: number;
  discount: number;
  tax_amount: number;
  line_total: number;
}

const PAGE_SIZE = 12;

function InvoicesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const { data: settings } = useSettings();
  const { data: invSettingsList } = useInvoiceSettings();
  const invSettings = invSettingsList?.[0];
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<Invoice | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [payFor, setPayFor] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("cash");

  const invoices = useQuery({
    queryKey: ["invoices"],
    queryFn: async () => {
      const { data, error } = await api.from("invoices").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as Invoice[];
    },
  });
  const customers = useQuery({
    queryKey: ["customers"],
    queryFn: async () => (await api.from("customers").select("id,name,phone").order("name")).data ?? [],
  });
  const items = useQuery({
    queryKey: ["invoice_items", view?.id],
    enabled: !!view,
    queryFn: async () => {
      const { data, error } = await api.from("invoice_items").select("*").eq("invoice_id", view!.id);
      if (error) throw error;
      return data as unknown as Item[];
    },
  });

  const labor = useQuery({
    queryKey: ["invoice_labor", view?.id],
    enabled: !!view,
    queryFn: async () => {
      const { data, error } = await api.from("invoice_labor").select("*").eq("invoice_id", view!.id).order("sort_order");
      if (error) throw error;
      return (data ?? []) as { id: string; description: string; amount: number }[];
    },
  });

  const custName = (id: string | null) => customers.data?.find((c) => c.id === id)?.name ?? "Walk-in";

  const all = invoices.data ?? [];
  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return all.filter((i) => {
      const matches = !q || i.invoice_no.toLowerCase().includes(q) || custName(i.customer_id).toLowerCase().includes(q);
      if (!matches) return false;
      if (status === "all") return true;
      if (status === "cancelled") return i.status === "cancelled";
      return i.status !== "cancelled" && i.payment_status === status;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, search, status, customers.data]);
  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selection = useSelection(rows);
  const [bulkCancel, setBulkCancel] = useState(false);
  const [paper, setPaper] = useState<"A4" | "A5">("A4");

  const active = all.filter((i) => i.status !== "cancelled");
  const totalSales = active.reduce((s, i) => s + num(i.total), 0);
  const totalDue = active.reduce((s, i) => s + num(i.due), 0);

  const exportRows = (list: Invoice[]) =>
    downloadCsv("invoices", list, [
      { key: "no", label: "Invoice", value: (r) => r.invoice_no },
      { key: "date", label: "Date", value: (r) => r.invoice_date },
      { key: "customer", label: "Customer", value: (r) => custName(r.customer_id) },
      { key: "total", label: "Total", value: (r) => r.total },
      { key: "paid", label: "Paid", value: (r) => r.paid },
      { key: "due", label: "Due", value: (r) => r.due },
      { key: "status", label: "Status", value: (r) => (r.status === "cancelled" ? "cancelled" : r.payment_status) },
    ]);


  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.rpc("cancel_invoice", { _invoice_id: id, _reason: "Cancelled from invoices" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Invoice cancelled and stock restored");
      void qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function bulkCancelRun() {
    const ids = selection.ids;
    let ok = 0;
    let failed = 0;
    for (const id of ids) {
      const { error } = await api.rpc("cancel_invoice", { _invoice_id: id, _reason: "Bulk cancelled" });
      if (error) failed += 1;
      else ok += 1;
    }
    selection.clear();
    void qc.invalidateQueries();
    if (ok) toast.success(`${ok} invoice${ok === 1 ? "" : "s"} cancelled`);
    if (failed) toast.error(`${failed} could not be cancelled`);
  }


  const receive = useMutation({
    mutationFn: async () => {
      if (!payFor?.customer_id) throw new Error("Walk-in invoices cannot take credit payments");
      if (num(payAmount) <= 0) throw new Error("Enter an amount");
      const { error } = await api.rpc("receive_customer_payment", {
        payload: {
          customer_id: payFor.customer_id,
          invoice_id: payFor.id,
          amount: num(payAmount),
          payment_date: toISODate(new Date()),
          method: payMethod,
          reference: payFor.invoice_no,
        },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Payment received");
      setPayFor(null);
      setPayAmount("");
      void qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can("invoices", "view")) return <NoAccess module="Invoices" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices"
        subtitle="Every sale, its payment status and printable copy"
        icon={ReceiptText}
        actions={
          <>
            <Select value={paper} onValueChange={(v) => setPaper(v as "A4" | "A5")}>
              <SelectTrigger className="w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="A4">A4</SelectItem>
                <SelectItem value="A5">A5</SelectItem>
              </SelectContent>
            </Select>
            {can("invoices", "export") ? (
              <Button variant="outline" onClick={() => exportRows(rows)}>
                <Download className="mr-2 size-4" /> Export
              </Button>
            ) : null}
          </>
        }

      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Invoices" value={all.length} icon={ReceiptText} tone="brand" loading={invoices.isLoading} />
        <StatCard label="Total sales" value={money(totalSales)} tone="success" loading={invoices.isLoading} />
        <StatCard label="Outstanding" value={money(totalDue)} tone="warning" loading={invoices.isLoading} />
      </div>

      <SectionCard
        title={`${rows.length} invoice${rows.length === 1 ? "" : "s"}`}
        bodyClassName="p-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="partial">Partial</SelectItem>
                <SelectItem value="due">Due</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search invoice no, customer…"
            />
          </div>
        }
      >
        {invoices.isLoading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : rows.length === 0 ? (
          <EmptyState title="No invoices found" description="Create a sale from the POS screen." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <SelectAllBox selection={selection} rows={paged} />
                  </TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead className="text-right">Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((i) => (
                  <TableRow key={i.id} data-state={selection.has(i.id) ? "selected" : undefined}>
                    <TableCell>
                      <RowBox selection={selection} id={i.id} />
                    </TableCell>
                    <TableCell>
                      <div className="num font-medium">{i.invoice_no}</div>
                      <div className="text-xs text-muted-foreground">{formatDate(i.invoice_date)}</div>
                    </TableCell>
                    <TableCell className="text-sm">{custName(i.customer_id)}</TableCell>
                    <TableCell className="num text-right font-medium">{money(i.total)}</TableCell>
                    <TableCell className="num text-right">{money(i.paid)}</TableCell>
                    <TableCell className="num text-right">{money(i.due)}</TableCell>
                    <TableCell>
                      <StatusPill status={i.status === "cancelled" ? "cancelled" : i.payment_status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" title="View" onClick={() => setView(i)}>
                          <Eye className="size-4" />
                        </Button>
                        {can("invoices", "print") ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Download / print PDF"
                            onClick={() =>
                              void downloadInvoicePdf([i.id], settings, invSettingsList, {
                                paper,
                                title: i.invoice_no,
                              })
                            }
                          >
                            <FileDown className="size-4" />
                          </Button>
                        ) : null}
                        {can("invoices", "payment") && i.status !== "cancelled" && num(i.due) > 0 && i.customer_id ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Receive payment"
                            onClick={() => {
                              setPayFor(i);
                              setPayAmount(String(i.due));
                            }}
                          >
                            <Banknote className="size-4 text-success" />
                          </Button>
                        ) : null}
                        {can("invoices", "cancel") && i.status !== "cancelled" ? (
                          <Button variant="ghost" size="icon" title="Cancel" onClick={() => setCancelId(i.id)}>
                            <Ban className="size-4 text-destructive" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} />
          </div>
        )}
      </SectionCard>

      <BulkBar
        count={selection.count}
        onClear={selection.clear}
        selectAllFiltered={{ total: rows.length, onSelectAll: () => selection.toggleMany(rows, true) }}
        actions={[
          {
            label: "Download PDF",
            icon: <FileDown className="size-4" />,
            hidden: !can("invoices", "print"),
            onClick: () =>
              void downloadInvoicePdf(selection.ids, settings, invSettingsList, {
                paper,
                title: `Selected-Invoices`,
              }),
          },
          {
            label: "Print",
            icon: <Printer className="size-4" />,
            hidden: !can("invoices", "print"),
            onClick: () =>
              void downloadInvoicePdf(selection.ids, settings, invSettingsList, { paper, title: "Invoices" }),
          },
          {
            label: "Export CSV",
            icon: <Download className="size-4" />,
            hidden: !can("invoices", "export"),
            onClick: () => exportRows(selection.selectedRows),
          },
          {
            label: "Cancel invoices",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !can("invoices", "cancel"),
            onClick: () => setBulkCancel(true),
          },
        ]}
      />


      <Dialog open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Invoice {view?.invoice_no}</DialogTitle>
          </DialogHeader>
          <div id="invoice-print" className="space-y-4 bg-card p-2">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
              <div>
                <p className="text-lg font-semibold">{settings?.company_name ?? "AutoParts POS"}</p>
                {invSettings?.show_address && settings?.company_address ? (
                  <p className="text-xs text-muted-foreground">{settings.company_address}</p>
                ) : null}
                {invSettings?.show_phone && settings?.company_phone ? (
                  <p className="text-xs text-muted-foreground">{settings.company_phone}</p>
                ) : null}
              </div>
              <div className="text-right text-sm">
                <p className="num font-medium">{view?.invoice_no}</p>
                <p className="text-xs text-muted-foreground">{formatDate(view?.invoice_date)}</p>
                <p className="text-xs text-muted-foreground">{custName(view?.customer_id ?? null)}</p>
              </div>
            </div>
            {items.isLoading ? (
              <TableSkeleton rows={3} cols={4} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Rate</TableHead>
                    <TableHead className="text-right">Disc</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(items.data ?? []).map((it) => (
                    <TableRow key={it.id}>
                      <TableCell>
                        <div className="text-sm">{it.product_name}</div>
                        <div className="text-xs text-muted-foreground">{it.sku}</div>
                      </TableCell>
                      <TableCell className="num text-right">{it.quantity}</TableCell>
                      <TableCell className="num text-right">{money(it.sale_price)}</TableCell>
                      <TableCell className="num text-right">{num(it.discount) ? `-${money(it.discount)}` : "—"}</TableCell>
                      <TableCell className="num text-right">{money(it.line_total)}</TableCell>
                    </TableRow>
                  ))}
                  {(labor.data ?? []).map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>
                        <div className="text-sm">{l.description}</div>
                        <div className="text-xs text-muted-foreground">Labour</div>
                      </TableCell>
                      <TableCell className="num text-right">—</TableCell>
                      <TableCell className="num text-right">—</TableCell>
                      <TableCell className="num text-right">{money(l.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="ml-auto max-w-xs space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="num">{money(view?.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="num">-{money(view?.discount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tax</span>
                <span className="num">{money(view?.tax_amount)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-1 font-semibold">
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
            {invSettings?.footer_note ? (
              <p className="border-t border-border pt-3 text-center text-xs text-muted-foreground">{invSettings.footer_note}</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setView(null)}>
              Close
            </Button>
            {can("invoices", "print") ? (
              <Button onClick={() => printElement("invoice-print", view?.invoice_no ?? "Invoice")}>
                <Printer className="mr-2 size-4" /> Print
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!payFor} onOpenChange={(o) => !o && setPayFor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Receive payment — {payFor?.invoice_no}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {payFor ? (
              <div className="rounded-lg bg-secondary/60 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Invoice total</span>
                  <span className="num font-medium">{money(payFor.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Already paid</span>
                  <span className="num">{money(payFor.paid)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-1.5">
                  <span className="text-muted-foreground">Remaining due</span>
                  <span className="num font-semibold text-primary">{money(payFor.due)}</span>
                </div>
              </div>
            ) : null}
            <div className="space-y-2">
              <Label>Amount</Label>
              <Input type="number" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              {payFor && num(payAmount) > 0 ? (
                <p className="num text-xs text-muted-foreground">
                  After this payment: {money(Math.max(num(payFor.due) - num(payAmount), 0))} remaining
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label>Method</Label>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank">Bank transfer</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayFor(null)}>
              Cancel
            </Button>
            <Button onClick={() => receive.mutate()} disabled={receive.isPending}>
              Receive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!cancelId}
        onOpenChange={(o) => !o && setCancelId(null)}
        title="Cancel this invoice?"
        description="Stock will be returned to inventory and customer ledger entries reversed."
        confirmLabel="Cancel invoice"
        onConfirm={() => {
          if (cancelId) cancel.mutate(cancelId);
          setCancelId(null);
        }}
      />

      <ConfirmDialog
        open={bulkCancel}
        onOpenChange={setBulkCancel}
        title={`Cancel ${selection.count} invoice${selection.count === 1 ? "" : "s"}?`}
        description="Stock will be returned to inventory and ledger entries reversed for every selected invoice."
        confirmLabel="Cancel invoices"
        onConfirm={() => {
          void bulkCancelRun();
          setBulkCancel(false);
        }}
      />
    </div>

  );
}
