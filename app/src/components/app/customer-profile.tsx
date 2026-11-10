import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog, EmptyState, StatCard } from "@/components/app/ui-kit";
import { QuickVehicleDialog } from "@/components/app/quick-create";
import { money, num, formatDate } from "@/lib/format";
import { toast } from "sonner";
import { CarFront, Plus, Trash2, Wallet, ReceiptText, Pencil } from "lucide-react";

export interface ProfileCustomer {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
}

interface Vehicle {
  id: string;
  name: string;
  make: string | null;
  model: string | null;
  model_year: number | null;
  registration_no: string | null;
  chassis_no: string | null;
  engine_no: string | null;
  notes: string | null;
}

interface Inv {
  id: string;
  invoice_no: string;
  invoice_date: string;
  vehicle_id: string | null;
  total: number;
  due: number;
  status: string;
}

/** Full customer profile: totals, vehicles with per-vehicle history, invoices. */
export function CustomerProfileDialog({
  customer,
  onOpenChange,
}: {
  customer: ProfileCustomer | null;
  onOpenChange: (o: boolean) => void;
}) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [addVehicle, setAddVehicle] = useState(false);
  const [editVehicle, setEditVehicle] = useState<Vehicle | null>(null);
  const [deleteVehicle, setDeleteVehicle] = useState<Vehicle | null>(null);
  const [historyOf, setHistoryOf] = useState<Vehicle | null>(null);
  const id = customer?.id ?? "";

  const vehicles = useQuery({
    queryKey: ["customer_vehicles", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await api
        .from("customer_vehicles")
        .select("*")
        .eq("customer_id", id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Vehicle[];
    },
  });

  const invoices = useQuery({
    queryKey: ["customer_invoices", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await api
        .from("invoices")
        .select("id,invoice_no,invoice_date,vehicle_id,total,due,status")
        .eq("customer_id", id)
        .order("invoice_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Inv[];
    },
  });

  const items = useQuery({
    queryKey: ["customer_vehicle_items", historyOf?.id],
    enabled: !!historyOf,
    queryFn: async () => {
      const ids = (invoices.data ?? []).filter((i) => i.vehicle_id === historyOf?.id).map((i) => i.id);
      if (!ids.length) return [] as { product_name: string; quantity: number; line_total: number; invoice_id: string }[];
      const { data, error } = await api
        .from("invoice_items")
        .select("product_name,quantity,line_total,invoice_id")
        .in("invoice_id", ids);
      if (error) throw error;
      return (data ?? []) as unknown as {
        product_name: string;
        quantity: number;
        line_total: number;
        invoice_id: string;
      }[];
    },
  });

  const live = (invoices.data ?? []).filter((i) => i.status !== "cancelled");
  const totals = useMemo(
    () => ({
      purchases: live.reduce((s, i) => s + num(i.total), 0),
      due: live.reduce((s, i) => s + num(i.due), 0),
      count: live.length,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invoices.data],
  );

  const vehicleStats = (vid: string) => {
    const list = live.filter((i) => i.vehicle_id === vid);
    return { total: list.reduce((s, i) => s + num(i.total), 0), count: list.length };
  };

  const removeVehicle = useMutation({
    mutationFn: async (v: Vehicle) => {
      const { error } = await api.from("customer_vehicles").delete().eq("id", v.id);
      if (error) throw error;
      await api.rpc("log_audit", { _action: "delete", _module: "vehicles", _reference: v.name });
    },
    onSuccess: () => {
      toast.success("Vehicle deleted");
      void qc.invalidateQueries({ queryKey: ["customer_vehicles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <Dialog open={!!customer} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{customer?.name}</DialogTitle>
          </DialogHeader>

          <div className="space-y-5">
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
              <span>Code: {customer?.code}</span>
              <span>Contact: {customer?.phone ?? "—"}</span>
              <span>City: {customer?.city ?? "—"}</span>
              {customer?.address ? <span>Address: {customer.address}</span> : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <StatCard label="Total purchases" value={money(totals.purchases)} icon={Wallet} tone="brand" />
              <StatCard label="Outstanding" value={money(totals.due)} icon={Wallet} tone="warning" />
              <StatCard label="Invoices" value={String(totals.count)} icon={ReceiptText} tone="info" />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <CarFront className="size-4" /> Vehicles ({vehicles.data?.length ?? 0})
                </h3>
                {can("vehicles", "create") ? (
                  <Button size="sm" variant="outline" onClick={() => setAddVehicle(true)}>
                    <Plus className="mr-1.5 size-4" /> Add another vehicle
                  </Button>
                ) : null}
              </div>

              {(vehicles.data?.length ?? 0) === 0 ? (
                <EmptyState title="No vehicles linked" description="Add a vehicle to track its parts history." />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {(vehicles.data ?? []).map((v) => {
                    const st = vehicleStats(v.id);
                    return (
                      <div key={v.id} className="card-3d rounded-2xl border border-border p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-medium">{v.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {v.make ?? "—"} {v.model ?? ""} {v.model_year ?? ""}
                            </p>
                          </div>
                          <div className="flex gap-1">
                            {can("vehicles", "edit") ? (
                              <Button variant="ghost" size="icon" title="Edit" onClick={() => setEditVehicle(v)}>
                                <Pencil className="size-4" />
                              </Button>
                            ) : null}
                            {can("vehicles", "delete") ? (
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Delete"
                                className="text-destructive"
                                onClick={() => setDeleteVehicle(v)}
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            ) : null}
                          </div>
                        </div>
                        <dl className="mt-3 grid grid-cols-2 gap-y-1 text-xs">
                          <dt className="text-muted-foreground">Registration</dt>
                          <dd className="num text-right">{v.registration_no ?? "—"}</dd>
                          <dt className="text-muted-foreground">Chassis</dt>
                          <dd className="num text-right">{v.chassis_no ?? "—"}</dd>
                          <dt className="text-muted-foreground">Engine</dt>
                          <dd className="num text-right">{v.engine_no ?? "—"}</dd>
                          <dt className="text-muted-foreground">Purchases</dt>
                          <dd className="num text-right font-medium">{money(st.total)}</dd>
                          <dt className="text-muted-foreground">Invoices</dt>
                          <dd className="num text-right font-medium">{st.count}</dd>
                        </dl>
                        <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => setHistoryOf(v)}>
                          View history &amp; parts
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Recent invoices</h3>
              {live.length === 0 ? (
                <EmptyState title="No invoices yet" description="Sales for this customer will appear here." />
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Vehicle</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">Due</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {live.slice(0, 15).map((i) => (
                        <TableRow key={i.id}>
                          <TableCell className="num font-medium">{i.invoice_no}</TableCell>
                          <TableCell className="text-sm">{formatDate(i.invoice_date)}</TableCell>
                          <TableCell className="text-sm">
                            {vehicles.data?.find((v) => v.id === i.vehicle_id)?.name ?? "—"}
                          </TableCell>
                          <TableCell className="num text-right">{money(i.total)}</TableCell>
                          <TableCell className="num text-right">{money(i.due)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Vehicle history */}
      <Dialog open={!!historyOf} onOpenChange={(o) => !o && setHistoryOf(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{historyOf?.name} — parts &amp; invoices</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {live
                .filter((i) => i.vehicle_id === historyOf?.id)
                .map((i) => (
                  <Badge key={i.id} variant="secondary" className="num">
                    {i.invoice_no} · {money(i.total)}
                  </Badge>
                ))}
            </div>
            {(items.data ?? []).length === 0 ? (
              <EmptyState title="No parts recorded" description="Parts sold for this vehicle will be listed here." />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(items.data ?? []).map((it, idx) => (
                      <TableRow key={`${it.invoice_id}-${idx}`}>
                        <TableCell>{it.product_name}</TableCell>
                        <TableCell className="num text-right">{num(it.quantity)}</TableCell>
                        <TableCell className="num text-right">{money(it.line_total)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <QuickVehicleDialog
        open={addVehicle}
        onOpenChange={setAddVehicle}
        customerId={id}
        customerName={customer?.name}
        onCreated={() => void qc.invalidateQueries({ queryKey: ["customer_vehicles"] })}
      />

      <EditVehicleDialog vehicle={editVehicle} onOpenChange={(o) => !o && setEditVehicle(null)} />

      <ConfirmDialog
        open={!!deleteVehicle}
        onOpenChange={(o) => !o && setDeleteVehicle(null)}
        title="Delete vehicle?"
        description="Vehicles linked to invoices cannot be deleted."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteVehicle) removeVehicle.mutate(deleteVehicle);
          setDeleteVehicle(null);
        }}
      />
    </>
  );
}

function EditVehicleDialog({ vehicle, onOpenChange }: { vehicle: Vehicle | null; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<Vehicle | null>(vehicle);
  const current = form && vehicle && form.id === vehicle.id ? form : vehicle;

  const save = useMutation({
    mutationFn: async () => {
      if (!current) return;
      const { error } = await api
        .from("customer_vehicles")
        .update({
          name: current.name,
          make: current.make,
          model: current.model,
          model_year: current.model_year,
          registration_no: current.registration_no,
          chassis_no: current.chassis_no,
          engine_no: current.engine_no,
          notes: current.notes,
        } as never)
        .eq("id", current.id);
      if (error) throw error;
      await api.rpc("log_audit", { _action: "update", _module: "vehicles", _reference: current.name });
    },
    onSuccess: () => {
      toast.success("Vehicle updated");
      void qc.invalidateQueries({ queryKey: ["customer_vehicles"] });
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const field = (key: keyof Vehicle, label: string, type: "text" | "number" = "text") => (
    <div className="space-y-2">
      <label className="text-sm font-medium">{label}</label>
      <input
        className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
        type={type}
        value={(current?.[key] as string | number | null) ?? ""}
        onChange={(e) =>
          current &&
          setForm({
            ...current,
            [key]: type === "number" ? (e.target.value ? Number(e.target.value) : null) : e.target.value,
          })
        }
      />
    </div>
  );

  return (
    <Dialog open={!!vehicle} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit vehicle</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {field("name", "Vehicle name")}
          {field("make", "Make / brand")}
          {field("model", "Model")}
          {field("model_year", "Year", "number")}
          {field("registration_no", "Registration no")}
          {field("chassis_no", "Chassis no")}
          {field("engine_no", "Engine no")}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            Save changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
