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
  ConfirmDialog,
  StatCard,
  Pager,
} from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Copy, Split, FileDown, Printer, Trash2, Download, Eye } from "lucide-react";
import { money, formatDate } from "@/lib/format";
import { downloadCsv } from "@/lib/export";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";
import { downloadInvoicePdf } from "@/lib/invoice-doc";
import { useSettings, useInvoiceSettings } from "@/hooks/use-settings";
import { DateRangeFilter, FilterBar, MultiSelect, inRange, useDateRange } from "@/components/app/filters";

export const Route = createFileRoute("/_protected/split-invoices")({
  head: () => ({
    meta: [
      { title: "Multi Invoice — AutoParts POS" },
      {
        name: "description",
        content: "Split a single sale into multiple invoices for fleet, insurance or warranty claims.",
      },
      { property: "og:title", content: "Multi Invoice — AutoParts POS" },
      { property: "og:description", content: "Split a single sale into multiple invoices automatically." },
    ],
  }),
  component: SplitPage,
});

interface Invoice {
  id: string;
  invoice_no: string;
  customer_id: string | null;
  invoice_date: string;
  total: number;
  paid: number;
  due: number;
  status: string;
  is_split: boolean;
  parent_invoice_id: string | null;
}

interface Customer {
  id: string;
  name: string;
  phone: string | null;
  code: string;
}

const PAGE_SIZE = 15;

function SplitPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const { data: settings } = useSettings();
  const { data: invSettingsList } = useInvoiceSettings();

  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<Invoice | null>(null);
  const [count, setCount] = useState("2");
  const [paper, setPaper] = useState<"A4" | "A5">("A4");
  const [customerIds, setCustomerIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [view, setView] = useState<Invoice | null>(null);
  const dr = useDateRange("this_month");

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
    queryFn: async () => {
      const { data, error } = await api.from("customers").select("id,name,phone,code").order("name");
      if (error) throw error;
      return (data ?? []) as unknown as Customer[];
    },
  });

  const custName = (id: string | null) => customers.data?.find((c) => c.id === id)?.name ?? "Walk-in";
  const all = useMemo(() => invoices.data ?? [], [invoices.data]);

  const source = useMemo(() => {
    const q = search.toLowerCase();
    return all
      .filter((i) => i.status !== "cancelled" && !i.is_split)
      .filter((i) => !q || i.invoice_no.toLowerCase().includes(q) || custName(i.customer_id).toLowerCase().includes(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, search, customers.data]);

  /* -------- generated split invoices with full filtering -------- */
  const generated = useMemo(() => {
    const q = search.toLowerCase();
    return all
      .filter((i) => i.is_split)
      .filter((i) => (customerIds.length === 0 ? true : i.customer_id && customerIds.includes(i.customer_id)))
      .filter((i) => (dr.key === "all" ? true : inRange(i.invoice_date, dr.range)))
      .filter((i) => !q || i.invoice_no.toLowerCase().includes(q) || custName(i.customer_id).toLowerCase().includes(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, search, customerIds, dr.range, dr.key, customers.data]);

  const selection = useSelection(generated);
  const pageRows = generated.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const totals = useMemo(
    () => ({
      count: generated.length,
      value: generated.reduce((s, i) => s + Number(i.total), 0),
      due: generated.reduce((s, i) => s + Number(i.due), 0),
    }),
    [generated],
  );

  const split = useMutation({
    mutationFn: async () => {
      if (!target) return;
      const n = Number(count);
      if (!n || n < 2) throw new Error("Choose at least 2 invoices");
      const { error } = await api.rpc("generate_split_invoices", { _invoice_id: target.id, _count: n });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Split invoices generated");
      setTarget(null);
      void qc.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error: itemErr } = await api.from("invoice_items").delete().in("invoice_id", ids);
      if (itemErr) throw itemErr;
      const { error } = await api.from("invoices").delete().in("id", ids).eq("is_split", true);
      if (error) throw error;
      await api.rpc("log_audit", {
        _action: "delete",
        _module: "invoices",
        _reference: `${ids.length} split invoice(s)`,
      });
    },
    onSuccess: () => {
      toast.success("Split invoices deleted");
      selection.clear();
      void qc.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function exportRows(rows: Invoice[]) {
    downloadCsv("split-invoices", rows, [
      { key: "invoice_no", label: "Invoice", value: (r) => r.invoice_no },
      { key: "date", label: "Date", value: (r) => r.invoice_date },
      { key: "customer", label: "Customer", value: (r) => custName(r.customer_id) },
      { key: "total", label: "Total", value: (r) => r.total },
      { key: "paid", label: "Paid", value: (r) => r.paid },
      { key: "due", label: "Due", value: (r) => r.due },
      {
        key: "origin",
        label: "Origin invoice",
        value: (r) => all.find((x) => x.id === r.parent_invoice_id)?.invoice_no ?? "",
      },
    ]);
  }

  function pdfTitle() {
    if (customerIds.length === 1) {
      const name = customers.data?.find((c) => c.id === customerIds[0])?.name ?? "Customer";
      return `${name.replace(/\s+/g, "-")}-Split-Invoices`;
    }
    return "Selected-Split-Invoices";
  }

  const activeFilters = (customerIds.length ? 1 : 0) + (dr.key === "all" ? 0 : 1) + (search ? 1 : 0);

  if (!can("invoices", "create")) return <NoAccess module="Multi Invoice" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Multi Invoice"
        subtitle="Distribute one sale across several invoices automatically"
        icon={Copy}
        actions={
          <Select value={paper} onValueChange={(v) => setPaper(v as "A4" | "A5")}>
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="A4">A4</SelectItem>
              <SelectItem value="A5">A5</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Split invoices" value={String(totals.count)} icon={Copy} tone="brand" />
        <StatCard label="Total value" value={money(totals.value)} icon={FileDown} tone="success" />
        <StatCard label="Outstanding" value={money(totals.due)} icon={Printer} tone="warning" />
      </div>

      <SectionCard
        title="Source invoices"
        description="Pick an invoice and choose how many copies its items should be split across."
        bodyClassName="p-0"
        actions={<SearchInput value={search} onChange={setSearch} placeholder="Search invoice, customer…" />}
      >
        {invoices.isLoading ? (
          <TableSkeleton rows={5} cols={4} />
        ) : source.length === 0 ? (
          <EmptyState title="No invoices available" description="Create a sale first from the POS screen." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {source.slice(0, 25).map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>
                      <div className="num font-medium">{i.invoice_no}</div>
                      <div className="text-xs text-muted-foreground">{formatDate(i.invoice_date)}</div>
                    </TableCell>
                    <TableCell className="text-sm">{custName(i.customer_id)}</TableCell>
                    <TableCell className="num text-right">{money(i.total)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => setTarget(i)}>
                        <Split className="mr-2 size-4" /> Split
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>

      <FilterBar
        activeCount={activeFilters}
        onReset={() => {
          setCustomerIds([]);
          dr.setKey("all");
          setSearch("");
        }}
      >
        <MultiSelect
          label="Customer"
          options={(customers.data ?? []).map((c) => ({
            value: c.id,
            label: c.name,
            hint: [c.phone, c.code].filter(Boolean).join(" · "),
          }))}
          selected={customerIds}
          onChange={(v) => {
            setCustomerIds(v);
            setPage(1);
          }}
          searchPlaceholder="Name, phone or ID…"
        />
        <DateRangeFilter state={dr} />
      </FilterBar>

      <SectionCard
        title={`Generated split invoices (${generated.length})`}
        bodyClassName="p-0"
        actions={
          can("invoices", "export") ? (
            <Button variant="outline" size="sm" onClick={() => exportRows(generated)}>
              <Download className="mr-2 size-4" /> Export
            </Button>
          ) : null
        }
      >
        {generated.length === 0 ? (
          <EmptyState title="Nothing matches" description="Split invoices you create will be listed here." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <SelectAllBox selection={selection} rows={pageRows} />
                  </TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Due</TableHead>
                  <TableHead>Origin</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((i) => (
                  <TableRow key={i.id} data-state={selection.has(i.id) ? "selected" : undefined}>
                    <TableCell>
                      <RowBox selection={selection} id={i.id} />
                    </TableCell>
                    <TableCell>
                      <div className="num font-medium">{i.invoice_no}</div>
                      <div className="text-xs text-muted-foreground">{formatDate(i.invoice_date)}</div>
                    </TableCell>
                    <TableCell className="text-sm">{custName(i.customer_id)}</TableCell>
                    <TableCell className="num text-right">{money(i.total)}</TableCell>
                    <TableCell className="num text-right">{money(i.due)}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {all.find((x) => x.id === i.parent_invoice_id)?.invoice_no ?? "—"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" title="View" onClick={() => setView(i)}>
                          <Eye className="size-4" />
                        </Button>
                        {can("invoices", "print") ? (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Download PDF"
                              onClick={() =>
                                void downloadInvoicePdf([i.id], settings, invSettingsList, {
                                  paper,
                                  title: i.invoice_no,
                                })
                              }
                            >
                              <FileDown className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Print"
                              onClick={() =>
                                void downloadInvoicePdf([i.id], settings, invSettingsList, {
                                  paper,
                                  title: i.invoice_no,
                                })
                              }
                            >
                              <Printer className="size-4" />
                            </Button>
                          </>
                        ) : null}
                        {can("invoices", "delete") ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Delete"
                            className="text-destructive"
                            onClick={() => setDeleteIds([i.id])}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={generated.length} onPage={setPage} />
          </div>
        )}
      </SectionCard>

      <BulkBar
        count={selection.count}
        onClear={selection.clear}
        selectAllFiltered={{ total: generated.length, onSelectAll: () => selection.toggleMany(generated, true) }}
        actions={[
          {
            label: "Download PDF",
            icon: <FileDown className="size-4" />,
            hidden: !can("invoices", "print"),
            onClick: () =>
              void downloadInvoicePdf(selection.ids, settings, invSettingsList, { paper, title: pdfTitle() }),
          },
          {
            label: "Print",
            icon: <Printer className="size-4" />,
            hidden: !can("invoices", "print"),
            onClick: () =>
              void downloadInvoicePdf(selection.ids, settings, invSettingsList, { paper, title: pdfTitle() }),
          },
          {
            label: "Export CSV",
            icon: <Download className="size-4" />,
            hidden: !can("invoices", "export"),
            onClick: () => exportRows(selection.selectedRows),
          },
          {
            label: "Delete",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !can("invoices", "delete"),
            onClick: () => setDeleteIds(selection.ids),
          },
        ]}
      />

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Split {target?.invoice_no}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Items are distributed as evenly as possible across the new invoices. The original invoice stays unchanged.
            </p>
            <div className="space-y-2">
              <Label>Number of invoices</Label>
              <Input type="number" min={2} value={count} onChange={(e) => setCount(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)}>
              Cancel
            </Button>
            <Button onClick={() => split.mutate()} disabled={split.isPending}>
              Generate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Split invoice {view?.invoice_no}</DialogTitle>
          </DialogHeader>
          {view ? (
            <div className="space-y-2 text-sm">
              <Row label="Customer" value={custName(view.customer_id)} />
              <Row label="Date" value={formatDate(view.invoice_date)} />
              <Row label="Total" value={money(view.total)} />
              <Row label="Paid" value={money(view.paid)} />
              <Row label="Due" value={money(view.due)} />
              <Row
                label="Origin invoice"
                value={all.find((x) => x.id === view.parent_invoice_id)?.invoice_no ?? "—"}
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() =>
                view &&
                void downloadInvoicePdf([view.id], settings, invSettingsList, { paper, title: view.invoice_no })
              }
            >
              <FileDown className="mr-2 size-4" /> Download PDF
            </Button>
            <Button onClick={() => setView(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteIds}
        onOpenChange={(o) => !o && setDeleteIds(null)}
        title={`Delete ${deleteIds?.length ?? 0} split invoice(s)?`}
        description="Split invoices do not affect stock, so this only removes the generated documents. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteIds) remove.mutate(deleteIds);
          setDeleteIds(null);
        }}
      />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-border/60 py-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="num font-medium">{value}</span>
    </div>
  );
}
