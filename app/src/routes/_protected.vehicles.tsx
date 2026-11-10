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
import { Car, Pencil, Plus, Trash2, Download } from "lucide-react";
import { downloadCsv } from "@/lib/export";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";

export const Route = createFileRoute("/_protected/vehicles")({
  head: () => ({
    meta: [
      { title: "Vehicles — AutoParts POS" },
      { name: "description", content: "Track customer vehicles, registration and chassis details for accurate part fitment." },
      { property: "og:title", content: "Vehicles — AutoParts POS" },
      { property: "og:description", content: "Track customer vehicles, registration and chassis details." },
    ],
  }),
  component: VehiclesPage,
});

interface Vehicle {
  id: string;
  customer_id: string;
  name: string;
  make: string | null;
  model: string | null;
  model_year: number | null;
  registration_no: string | null;
  chassis_no: string | null;
  engine_no: string | null;
  color: string | null;
  notes: string | null;
  is_active: boolean;
}

const EMPTY = {
  customer_id: "",
  name: "",
  make: "",
  model: "",
  model_year: "",
  registration_no: "",
  chassis_no: "",
  engine_no: "",
  color: "",
  notes: "",
};

const PAGE_SIZE = 12;

function VehiclesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);

  const vehicles = useQuery({
    queryKey: ["customer_vehicles"],
    queryFn: async () => {
      const { data, error } = await api.from("customer_vehicles").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as Vehicle[];
    },
  });
  const customers = useQuery({
    queryKey: ["customers"],
    queryFn: async () => (await api.from("customers").select("id,name,code").order("name")).data ?? [],
  });

  const custName = (id: string) => customers.data?.find((c) => c.id === id)?.name ?? "—";

  const all = vehicles.data ?? [];
  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return all.filter(
      (v) =>
        !q ||
        v.name.toLowerCase().includes(q) ||
        (v.registration_no ?? "").toLowerCase().includes(q) ||
        (v.make ?? "").toLowerCase().includes(q) ||
        custName(v.customer_id).toLowerCase().includes(q),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, search, customers.data]);
  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selection = useSelection(rows);

  const csvColumns = [
    { key: "customer", label: "Customer", value: (r: Vehicle) => custName(r.customer_id) },
    { key: "name", label: "Vehicle", value: (r: Vehicle) => r.name },
    { key: "reg", label: "Registration", value: (r: Vehicle) => r.registration_no ?? "" },
    { key: "make", label: "Make", value: (r: Vehicle) => r.make ?? "" },
    { key: "model", label: "Model", value: (r: Vehicle) => r.model ?? "" },
    { key: "year", label: "Year", value: (r: Vehicle) => r.model_year ?? "" },
  ];

  const save = useMutation({
    mutationFn: async () => {
      if (!form.customer_id) throw new Error("Select a customer");
      if (!form.name.trim()) throw new Error("Vehicle name is required");
      const payload = {
        customer_id: form.customer_id,
        name: form.name.trim(),
        make: form.make.trim() || null,
        model: form.model.trim() || null,
        model_year: form.model_year ? Number(form.model_year) : null,
        registration_no: form.registration_no.trim() || null,
        chassis_no: form.chassis_no.trim() || null,
        engine_no: form.engine_no.trim() || null,
        color: form.color.trim() || null,
        notes: form.notes.trim() || null,
      };
      if (editing) {
        const { error } = await api.from("customer_vehicles").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await api.from("customer_vehicles").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editing ? "Vehicle updated" : "Vehicle added");
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ["customer_vehicles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await api.from("customer_vehicles").delete().in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Vehicle(s) deleted");
      selection.clear();
      void qc.invalidateQueries({ queryKey: ["customer_vehicles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can("vehicles", "view")) return <NoAccess module="Vehicles" />;

  function openNew() {
    setEditing(null);
    setForm({ ...EMPTY });
    setOpen(true);
  }
  function openEdit(v: Vehicle) {
    setEditing(v);
    setForm({
      customer_id: v.customer_id,
      name: v.name,
      make: v.make ?? "",
      model: v.model ?? "",
      model_year: v.model_year ? String(v.model_year) : "",
      registration_no: v.registration_no ?? "",
      chassis_no: v.chassis_no ?? "",
      engine_no: v.engine_no ?? "",
      color: v.color ?? "",
      notes: v.notes ?? "",
    });
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vehicles"
        subtitle="Customer vehicles for precise spare-part fitment"
        icon={Car}
        actions={
          <>
            {can("vehicles", "export") ? (
              <Button
                variant="outline"
                onClick={() =>
                  downloadCsv("vehicles", rows, csvColumns)
                }
              >
                <Download className="mr-2 size-4" /> Export
              </Button>
            ) : null}
            {can("vehicles", "create") ? (
              <Button onClick={openNew}>
                <Plus className="mr-2 size-4" /> Add Vehicle
              </Button>
            ) : null}
          </>
        }
      />

      <SectionCard
        title={`${rows.length} vehicle${rows.length === 1 ? "" : "s"}`}
        bodyClassName="p-0"
        actions={
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search registration, make, owner…"
          />
        }
      >
        {vehicles.isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : rows.length === 0 ? (
          <EmptyState title="No vehicles yet" description="Attach vehicles to customers for faster parts lookup." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <SelectAllBox selection={selection} rows={paged} />
                  </TableHead>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Registration</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((v) => (
                  <TableRow key={v.id} data-state={selection.has(v.id) ? "selected" : undefined}>
                    <TableCell>
                      <RowBox selection={selection} id={v.id} />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{v.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {[v.make, v.model, v.model_year].filter(Boolean).join(" • ") || "—"}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{custName(v.customer_id)}</TableCell>
                    <TableCell className="num text-sm">{v.registration_no ?? "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {v.chassis_no ? <div>Chassis: {v.chassis_no}</div> : null}
                      {v.engine_no ? <div>Engine: {v.engine_no}</div> : null}
                      {v.color ? <div>Colour: {v.color}</div> : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {can("vehicles", "edit") ? (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(v)} title="Edit">
                            <Pencil className="size-4" />
                          </Button>
                        ) : null}
                        {can("vehicles", "delete") ? (
                          <Button variant="ghost" size="icon" onClick={() => setDeleteIds([v.id])} title="Delete">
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
            <DialogTitle>{editing ? "Edit vehicle" : "Add vehicle"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Customer</Label>
              <Select value={form.customer_id} onValueChange={(v) => setForm({ ...form, customer_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select customer" />
                </SelectTrigger>
                <SelectContent>
                  {(customers.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Vehicle name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Corolla GLi" />
            </div>
            <div className="space-y-2">
              <Label>Registration no.</Label>
              <Input value={form.registration_no} onChange={(e) => setForm({ ...form, registration_no: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Make</Label>
              <Input value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Model</Label>
              <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Model year</Label>
              <Input type="number" value={form.model_year} onChange={(e) => setForm({ ...form, model_year: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Colour</Label>
              <Input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Chassis no.</Label>
              <Input value={form.chassis_no} onChange={(e) => setForm({ ...form, chassis_no: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Engine no.</Label>
              <Input value={form.engine_no} onChange={(e) => setForm({ ...form, engine_no: e.target.value })} />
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
              {editing ? "Save changes" : "Add vehicle"}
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
            hidden: !can("vehicles", "export"),
            onClick: () => downloadCsv("vehicles", selection.selectedRows, csvColumns),
          },
          {
            label: "Download",
            icon: <Download className="size-4" />,
            hidden: !can("vehicles", "export"),
            onClick: () => downloadCsv("vehicles-selected", selection.selectedRows, csvColumns),
          },
          {
            label: "Delete",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !can("vehicles", "delete"),
            onClick: () => setDeleteIds(selection.ids),
          },
        ]}
      />

      <ConfirmDialog
        open={!!deleteIds}
        onOpenChange={(o) => !o && setDeleteIds(null)}
        title={`Delete ${deleteIds?.length ?? 0} record(s)?`}
        description="This removes the vehicle record(s) from the customer profile."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteIds) remove.mutate(deleteIds);
          setDeleteIds(null);
        }}
      />
    </div>
  );
}
