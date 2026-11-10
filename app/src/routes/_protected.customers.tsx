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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Users, Pencil, Plus, Trash2, Download, MessageCircle, Eye } from "lucide-react";
import { downloadCsv } from "@/lib/export";
import { money, num } from "@/lib/format";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";
import { CustomerProfileDialog } from "@/components/app/customer-profile";


export const Route = createFileRoute("/_protected/customers")({
  head: () => ({
    meta: [
      { title: "Customers — AutoParts POS" },
      { name: "description", content: "Customer directory with balances, contacts and vehicle history." },
      { property: "og:title", content: "Customers — AutoParts POS" },
      { property: "og:description", content: "Customer directory with balances, contacts and vehicle history." },
    ],
  }),
  component: CustomersPage,
});

interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  notes: string | null;
  opening_balance: number;
  is_active: boolean;
}

const EMPTY = {
  name: "",
  phone: "",
  whatsapp: "",
  email: "",
  address: "",
  city: "",
  notes: "",
  opening_balance: "0",
  is_active: true,
};

const PAGE_SIZE = 12;

function CustomersPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [profile, setProfile] = useState<Customer | null>(null);


  const customers = useQuery({
    queryKey: ["customers"],
    queryFn: async () => {
      const { data, error } = await api.from("customers").select("*").order("name");
      if (error) throw error;
      return data as unknown as Customer[];
    },
  });

  const balances = useQuery({
    queryKey: ["invoice-dues"],
    queryFn: async () => {
      const { data, error } = await api.from("invoices").select("customer_id,due,status");
      if (error) throw error;
      const map = new Map<string, number>();
      for (const r of data ?? []) {
        if (!r.customer_id || r.status === "cancelled") continue;
        map.set(r.customer_id, (map.get(r.customer_id) ?? 0) + num(r.due));
      }
      return map;
    },
  });

  // Lets staff find a customer by any vehicle registered to them (reg / chassis / engine no.).
  const vehicleIndex = useQuery({
    queryKey: ["customer_vehicles", "search-index"],
    queryFn: async () => {
      const { data, error } = await api.from("customer_vehicles").select("customer_id,name,registration_no,chassis_no,engine_no");
      if (error) throw error;
      const map = new Map<string, string>();
      for (const v of data ?? []) {
        const text = [v.registration_no, v.chassis_no, v.engine_no, v.name].filter(Boolean).join(" ").toLowerCase();
        map.set(v.customer_id, `${map.get(v.customer_id) ?? ""} ${text}`);
      }
      return map;
    },
    staleTime: 60_000,
  });

  const all = customers.data ?? [];
  const rows = useMemo(() => {
    const q = search.toLowerCase().trim();
    const qPlate = q.replace(/[\s-]/g, "");
    return all.filter((c) => {
      if (!q) return true;
      const veh = vehicleIndex.data?.get(c.id) ?? "";
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        (c.phone ?? "").includes(q) ||
        (c.city ?? "").toLowerCase().includes(q) ||
        veh.includes(q) ||
        (qPlate.length > 1 && veh.replace(/[\s-]/g, "").includes(qPlate))
      );
    });
  }, [all, search, vehicleIndex.data]);
  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalDue = Array.from(balances.data?.values() ?? []).reduce((s, v) => s + v, 0);
  const selection = useSelection(rows);


  const save = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Customer name is required");
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        whatsapp: form.whatsapp.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        notes: form.notes.trim() || null,
        opening_balance: num(form.opening_balance),
        is_active: form.is_active,
      };
      if (editing) {
        const { error } = await api.from("customers").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await api.from("customers").insert(payload);
        if (error) throw error;
      }
      await api.rpc("log_audit", {
        _action: editing ? "update" : "create",
        _module: "customers",
        _reference: payload.name,
      });
    },
    onSuccess: () => {
      toast.success(editing ? "Customer updated" : "Customer added");
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await api.from("customers").delete().in("id", ids);
      if (error) throw error;
      await api.rpc("log_audit", {
        _action: "delete",
        _module: "customers",
        _reference: `${ids.length} customer(s)`,
      });
    },
    onSuccess: () => {
      toast.success("Customer(s) deleted");
      selection.clear();
      void qc.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const csvColumns = [
    { key: "code", label: "Code", value: (r: Customer) => r.code },
    { key: "name", label: "Name", value: (r: Customer) => r.name },
    { key: "phone", label: "Phone", value: (r: Customer) => r.phone ?? "" },
    { key: "whatsapp", label: "WhatsApp", value: (r: Customer) => r.whatsapp ?? "" },
    { key: "email", label: "Email", value: (r: Customer) => r.email ?? "" },
    { key: "city", label: "City", value: (r: Customer) => r.city ?? "" },
    { key: "address", label: "Address", value: (r: Customer) => r.address ?? "" },
    { key: "due", label: "Outstanding", value: (r: Customer) => balances.data?.get(r.id) ?? 0 },
  ];


  if (!can("customers", "view")) return <NoAccess module="Customers" />;

  function openNew() {
    setEditing(null);
    setForm({ ...EMPTY });
    setOpen(true);
  }
  function openEdit(c: Customer) {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone ?? "",
      whatsapp: c.whatsapp ?? "",
      email: c.email ?? "",
      address: c.address ?? "",
      city: c.city ?? "",
      notes: c.notes ?? "",
      opening_balance: String(c.opening_balance),
      is_active: c.is_active,
    });
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        subtitle="Walk-in and account customers with running balances"
        icon={Users}
        actions={
          <>
            {can("customers", "export") ? (
              <Button
                variant="outline"
                onClick={() =>
                  downloadCsv("customers", rows, [
                    { key: "code", label: "Code", value: (r) => r.code },
                    { key: "name", label: "Name", value: (r) => r.name },
                    { key: "phone", label: "Phone", value: (r) => r.phone ?? "" },
                    { key: "city", label: "City", value: (r) => r.city ?? "" },
                    { key: "due", label: "Outstanding", value: (r) => balances.data?.get(r.id) ?? 0 },
                  ])
                }
              >
                <Download className="mr-2 size-4" /> Export
              </Button>
            ) : null}
            {can("customers", "create") ? (
              <Button onClick={openNew}>
                <Plus className="mr-2 size-4" /> Add Customer
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total customers" value={all.length} icon={Users} tone="brand" loading={customers.isLoading} />
        <StatCard label="Active" value={all.filter((c) => c.is_active).length} tone="success" />
        <StatCard label="Total outstanding" value={money(totalDue)} tone="warning" loading={balances.isLoading} />
      </div>

      <SectionCard
        title={`${rows.length} customer${rows.length === 1 ? "" : "s"}`}
        bodyClassName="p-0"
        actions={
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search name, phone or vehicle no.…"
          />
        }
      >
        {customers.isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : rows.length === 0 ? (
          <EmptyState title="No customers yet" description="Add a customer to start tracking sales and balances." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <SelectAllBox selection={selection} rows={paged} />
                  </TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>City</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((c) => (
                  <TableRow key={c.id} data-state={selection.has(c.id) ? "selected" : undefined}>
                    <TableCell>
                      <RowBox selection={selection} id={c.id} />
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        className="text-left font-medium hover:text-primary"
                        onClick={() => setProfile(c)}
                      >
                        {c.name}
                      </button>
                      <div className="text-xs text-muted-foreground">{c.code}</div>
                    </TableCell>

                    <TableCell className="text-sm text-muted-foreground">
                      {c.phone ?? "—"}
                      {c.email ? <div className="text-xs">{c.email}</div> : null}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{c.city ?? "—"}</TableCell>
                    <TableCell className="num text-right font-medium">{money(balances.data?.get(c.id) ?? 0)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" title="View profile" onClick={() => setProfile(c)}>
                          <Eye className="size-4" />
                        </Button>
                        {c.whatsapp ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="WhatsApp"
                            onClick={() =>
                              window.open(`https://wa.me/${(c.whatsapp ?? "").replace(/\D/g, "")}`, "_blank", "noopener")
                            }
                          >
                            <MessageCircle className="size-4 text-success" />
                          </Button>
                        ) : null}
                        {can("customers", "edit") ? (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(c)} title="Edit">
                            <Pencil className="size-4" />
                          </Button>
                        ) : null}
                        {can("customers", "delete") ? (
                          <Button variant="ghost" size="icon" onClick={() => setDeleteIds([c.id])} title="Delete">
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
            <DialogTitle>{editing ? "Edit customer" : "Add customer"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>WhatsApp</Label>
              <Input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>City</Label>
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Opening balance</Label>
              <Input
                type="number"
                value={form.opening_balance}
                onChange={(e) => setForm({ ...form, opening_balance: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-3 pt-6">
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
              {editing ? "Save changes" : "Add customer"}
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
            hidden: !can("customers", "export"),
            onClick: () => downloadCsv("customers", selection.selectedRows, csvColumns),
          },
          {
            label: "Download",
            icon: <Download className="size-4" />,
            hidden: !can("customers", "export"),
            onClick: () => downloadCsv("customers-selected", selection.selectedRows, csvColumns),
          },
          {
            label: "Delete",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !can("customers", "delete"),
            onClick: () => setDeleteIds(selection.ids),
          },
        ]}
      />

      <CustomerProfileDialog customer={profile} onOpenChange={(o) => !o && setProfile(null)} />

      <ConfirmDialog
        open={!!deleteIds}
        onOpenChange={(o) => !o && setDeleteIds(null)}
        title={`Delete ${deleteIds?.length ?? 0} customer(s)?`}
        description="Customers linked to invoices cannot be deleted."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteIds) remove.mutate(deleteIds);
          setDeleteIds(null);
        }}
      />

    </div>
  );
}
