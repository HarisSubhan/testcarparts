import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

/** Compact customer creation used inside the billing screen (never leaves the invoice). */
export function QuickCustomerDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (customer: { id: string; name: string }) => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name.trim()) return;
    setSaving(true);
    const { data, error } = await api
      .from("customers")
      .insert({ name: name.trim(), phone: phone.trim() || null, address: address.trim() || null } as never)
      .select("id,name")
      .single();
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await api.rpc("log_audit", { _action: "create", _module: "customers", _reference: name.trim() });
    await qc.invalidateQueries({ queryKey: ["customers"] });
    toast.success(`${data.name} added and selected`);
    onCreated({ id: data.id as string, name: data.name as string });
    setName("");
    setPhone("");
    setAddress("");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New customer</DialogTitle>
          <DialogDescription>Saved instantly and selected on the current invoice.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="qc-name">Customer name</Label>
            <Input id="qc-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ahmed Raza" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="qc-phone">Contact number</Label>
            <Input id="qc-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300-1234567" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="qc-addr">Address</Label>
            <Textarea id="qc-addr" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || saving} onClick={() => void save()}>
            Save &amp; select
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Compact vehicle creation tied to a customer. */
export function QuickVehicleDialog({
  open,
  onOpenChange,
  customerId,
  customerName,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  customerId: string;
  customerName?: string | undefined;
  onCreated: (vehicle: { id: string; name: string }) => void;
}) {
  const qc = useQueryClient();
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [reg, setReg] = useState("");
  const [chassis, setChassis] = useState("");
  const [engine, setEngine] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const label = [make.trim(), model.trim(), year.trim()].filter(Boolean).join(" ");

  async function save() {
    if (!customerId) {
      toast.error("Select a customer first");
      return;
    }
    if (!label) return;
    setSaving(true);
    const { data, error } = await api
      .from("customer_vehicles")
      .insert({
        customer_id: customerId,
        name: label,
        make: make.trim() || null,
        model: model.trim() || null,
        model_year: year ? Number(year) : null,
        registration_no: reg.trim() || null,
        chassis_no: chassis.trim() || null,
        engine_no: engine.trim() || null,
        notes: notes.trim() || null,
      } as never)
      .select("id,name")
      .single();
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await api.rpc("log_audit", { _action: "create", _module: "vehicles", _reference: label });
    await qc.invalidateQueries({ queryKey: ["customer_vehicles"] });
    toast.success(`${data.name} added and selected`);
    onCreated({ id: data.id as string, name: data.name as string });
    setMake("");
    setModel("");
    setYear("");
    setReg("");
    setChassis("");
    setEngine("");
    setNotes("");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New vehicle{customerName ? ` — ${customerName}` : ""}</DialogTitle>
          <DialogDescription>Linked to the customer and selected on the current invoice.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="qv-make">Make / brand</Label>
            <Input id="qv-make" autoFocus value={make} onChange={(e) => setMake(e.target.value)} placeholder="Toyota" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="qv-model">Model</Label>
            <Input id="qv-model" value={model} onChange={(e) => setModel(e.target.value)} placeholder="Corolla" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="qv-year">Year</Label>
            <Input id="qv-year" type="number" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2018" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="qv-reg">Registration no</Label>
            <Input id="qv-reg" value={reg} onChange={(e) => setReg(e.target.value)} placeholder="ABC-123" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="qv-chassis">Chassis no</Label>
            <Input id="qv-chassis" value={chassis} onChange={(e) => setChassis(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="qv-engine">Engine no</Label>
            <Input id="qv-engine" value={engine} onChange={(e) => setEngine(e.target.value)} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="qv-notes">Notes</Label>
            <Textarea id="qv-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!label || saving} onClick={() => void save()}>
            Save &amp; select
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
