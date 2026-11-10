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
  Pager,
} from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Truck, Pencil, Plus, Trash2, Download, Banknote } from "lucide-react";
import { downloadCsv } from "@/lib/export";
import { money, num, toISODate } from "@/lib/format";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";

export const Route = createFileRoute("/_protected/suppliers")({
  head: () => ({
    meta: [
      { title: "Suppliers — AutoParts POS" },
      { name: "description", content: "Supplier directory, payables and payment history for your parts vendors." },
      { property: "og:title", content: "Suppliers — AutoParts POS" },
      { property: "og:description", content: "Supplier directory, payables and payment history." },
    ],
  }),
  component: SuppliersPage,
});

interface Supplier {
  id: string;
  code: string;
  name: string;
  company: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  tax_number: string | null;
  notes: string | null;
  opening_balance: number;
  is_active: boolean;
}

const EMPTY = {
  name: "",
  company: "",
  phone: "",
  email: "",
  address: "",
  tax_number: "",
  notes: "",
  opening_balance: "0",
  is_active: true,
};

const PAGE_SIZE = 12;

function SuppliersPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [payFor, setPayFor] = useState<Supplier | null>(null);
  const [pay, setPay] = useState({ amount: "", method: "cash", bank_account_id: "", reference: "", notes: "" });

  const suppliers = useQuery({
    queryKey: ["suppliers"],
    queryFn: async () => {
      const { data, error } = await api.from("suppliers").select("*").order("name");
      if (error) throw error;
      return data as unknown as Supplier[];
    },
  });
  const banks = useQuery({
    queryKey: ["bank_accounts"],
    queryFn: async () => (await api.from("bank_accounts").select("id,bank_name,account_title").order("bank_name")).data ?? [],
  });
  const dues = useQuery({
    queryKey: ["purchase-dues"],
    queryFn: async () => {
      const { data, error } = await api.from("purchases").select("supplier_id,due,status");
      if (error) throw error;
      const map = new Map<string, number>();
      for (const r of data ?? []) {
        if (!r.supplier_id || r.status === "cancelled") continue;
        map.set(r.supplier_id, (map.get(r.supplier_id) ?? 0) + num(r.due));
      }
      return map;
    },
  });

  const all = suppliers.data ?? [];
  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return all.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.company ?? "").toLowerCase().includes(q) ||
        (s.phone ?? "").includes(q),
    );
  }, [all, search]);
  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const payable = Array.from(dues.data?.values() ?? []).reduce((s, v) => s + v, 0);
  const selection = useSelection(rows);

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Supplier name is required");
      const payload = {
        name: form.name.trim(),
        company: form.company.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        tax_number: form.tax_number.trim() || null,
        notes: form.notes.trim() || null,
        opening_balance: num(form.opening_balance),
        is_active: form.is_active,
      };
      if (editing) {
        const { error } = await api.from("suppliers").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await api.from("suppliers").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editing ? "Supplier updated" : "Supplier added");
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ["suppliers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await api.from("suppliers").delete().in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Supplier(s) deleted");
      selection.clear();
      void qc.invalidateQueries({ queryKey: ["suppliers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const csvColumns = [
    { key: "code", label: "Code", value: (r: Supplier) => r.code },
    { key: "name", label: "Name", value: (r: Supplier) => r.name },
    { key: "company", label: "Company", value: (r: Supplier) => r.company ?? "" },
    { key: "phone", label: "Phone", value: (r: Supplier) => r.phone ?? "" },
    { key: "payable", label: "Payable", value: (r: Supplier) => dues.data?.get(r.id) ?? 0 },
  ];

  const makePayment = useMutation({
    mutationFn: async () => {
      if (!payFor) return;
      if (num(pay.amount) <= 0) throw new Error("Enter a payment amount");
      const { error } = await api.rpc("pay_supplier", {
        payload: {
          supplier_id: payFor.id,
          amount: num(pay.amount),
          payment_date: toISODate(new Date()),
          method: pay.method,
          bank_account_id: pay.bank_account_id || null,
          reference: pay.reference || null,
          notes: pay.notes || null,
        },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Payment recorded");
      setPayFor(null);
      setPay({ amount: "", method: "cash", bank_account_id: "", reference: "", notes: "" });
      void qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can("suppliers", "view")) return <NoAccess module="Suppliers" />;

  function openNew() {
    setEditing(null);
    setForm({ ...EMPTY });
    setOpen(true);
  }
  function openEdit(s: Supplier) {
    setEditing(s);
    setForm({
      name: s.name,
      company: s.company ?? "",
      phone: s.phone ?? "",
      email: s.email ?? "",
      address: s.address ?? "",
      tax_number: s.tax_number ?? "",
      notes: s.notes ?? "",
      opening_balance: String(s.opening_balance),
      is_active: s.is_active,
    });
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers"
        subtitle="Vendors, payables and payment history"
        icon={Truck}
        actions={
          <>
            {can("suppliers", "export") ? (
              <Button
                variant="outline"
                onClick={() =>
                  downloadCsv("suppliers", rows, [
                    { key: "code", label: "Code", value: (r) => r.code },
                    { key: "name", label: "Name", value: (r) => r.name },
                    { key: "company", label: "Company", value: (r) => r.company ?? "" },
                    { key: "phone", label: "Phone", value: (r) => r.phone ?? "" },
                    { key: "payable", label: "Payable", value: (r) => dues.data?.get(r.id) ?? 0 },
                  ])
                }
              >
                <Download className="mr-2 size-4" /> Export
              </Button>
            ) : null}
            {can("suppliers", "create") ? (
              <Button onClick={openNew}>
                <Plus className="mr-2 size-4" /> Add Supplier
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total suppliers" value={all.length} icon={Truck} tone="brand" loading={suppliers.isLoading} />
        <StatCard label="Active" value={all.filter((s) => s.is_active).length} tone="success" />
        <StatCard label="Total payable" value={money(payable)} tone="danger" loading={dues.isLoading} />
      </div>

      <SectionCard
        title={`${rows.length} supplier${rows.length === 1 ? "" : "s"}`}
        bodyClassName="p-0"
        actions={
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search supplier, company…"
          />
        }
      >
        {suppliers.isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : rows.length === 0 ? (
          <EmptyState title="No suppliers yet" description="Add vendors to start recording purchases." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <SelectAllBox selection={selection} rows={paged} />
                  </TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead className="text-right">Payable</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((s) => (
                  <TableRow key={s.id} data-state={selection.has(s.id) ? "selected" : undefined}>
                    <TableCell>
                      <RowBox selection={selection} id={s.id} />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {s.code}
                        {s.company ? ` • ${s.company}` : ""}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {s.phone ?? "—"}
                      {s.email ? <div className="text-xs">{s.email}</div> : null}
                    </TableCell>
                    <TableCell className="num text-right font-medium">{money(dues.data?.get(s.id) ?? 0)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {can("purchases", "payment") ? (
                          <Button variant="ghost" size="icon" title="Pay supplier" onClick={() => setPayFor(s)}>
                            <Banknote className="size-4 text-success" />
                          </Button>
                        ) : null}
                        {can("suppliers", "edit") ? (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(s)} title="Edit">
                            <Pencil className="size-4" />
                          </Button>
                        ) : null}
                        {can("suppliers", "delete") ? (
                          <Button variant="ghost" size="icon" onClick={() => setDeleteIds([s.id])} title="Delete">
                            <Trash2 className="size-4 text-destructive" />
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit supplier" : "Add supplier"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Company</Label>
              <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Tax / NTN number</Label>
              <Input value={form.tax_number} onChange={(e) => setForm({ ...form, tax_number: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Opening balance</Label>
              <Input
                type="number"
                value={form.opening_balance}
                onChange={(e) => setForm({ ...form, opening_balance: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
              <Label>Active</Label>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Address</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {editing ? "Save changes" : "Add supplier"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!payFor} onOpenChange={(o) => !o && setPayFor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pay {payFor?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Outstanding payable:{" "}
              <span className="num font-medium text-foreground">{money(payFor ? (dues.data?.get(payFor.id) ?? 0) : 0)}</span>
            </p>
            <div className="space-y-2">
              <Label>Amount</Label>
              <Input type="number" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Method</Label>
              <Select value={pay.method} onValueChange={(v) => setPay({ ...pay, method: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank">Bank transfer</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {pay.method !== "cash" ? (
              <div className="space-y-2">
                <Label>Bank account</Label>
                <Select value={pay.bank_account_id} onValueChange={(v) => setPay({ ...pay, bank_account_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select account" />
                  </SelectTrigger>
                  <SelectContent>
                    {(banks.data ?? []).map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.bank_name} — {b.account_title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="space-y-2">
              <Label>Reference</Label>
              <Input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayFor(null)}>
              Cancel
            </Button>
            <Button onClick={() => makePayment.mutate()} disabled={makePayment.isPending}>
              Record payment
            </Button>
          </DialogFooter>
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
            hidden: !can("suppliers", "export"),
            onClick: () => downloadCsv("suppliers", selection.selectedRows, csvColumns),
          },
          {
            label: "Download",
            icon: <Download className="size-4" />,
            hidden: !can("suppliers", "export"),
            onClick: () => downloadCsv("suppliers-selected", selection.selectedRows, csvColumns),
          },
          {
            label: "Delete",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !can("suppliers", "delete"),
            onClick: () => setDeleteIds(selection.ids),
          },
        ]}
      />

      <ConfirmDialog
        open={!!deleteIds}
        onOpenChange={(o) => !o && setDeleteIds(null)}
        title={`Delete ${deleteIds?.length ?? 0} supplier(s)?`}
        description="Suppliers linked to purchases cannot be deleted."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteIds) remove.mutate(deleteIds);
          setDeleteIds(null);
        }}
      />
    </div>
  );
}
