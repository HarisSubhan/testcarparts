import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader, SectionCard, SearchInput, EmptyState, NoAccess } from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { ScanBarcode, Minus, Plus, Trash2, ShoppingBag, UserPlus, CarFront, Wrench, Search, Tag } from "lucide-react";
import { money, num, qty, toISODate } from "@/lib/format";
import { useSettings } from "@/hooks/use-settings";
import { QuickCustomerDialog, QuickVehicleDialog } from "@/components/app/quick-create";


export const Route = createFileRoute("/_protected/pos")({
  head: () => ({
    meta: [
      { title: "POS Billing — AutoParts POS" },
      { name: "description", content: "Fast counter billing for car spare parts with barcode search and instant invoicing." },
      { property: "og:title", content: "POS Billing — AutoParts POS" },
      { property: "og:description", content: "Fast counter billing for car spare parts with instant invoicing." },
    ],
  }),
  component: PosPage,
});

interface Prod {
  id: string;
  name: string;
  sku: string;
  sale_price: number;
  tax_rate: number;
  quantity: number;
  is_active: boolean;
  unit: string | null;
}

interface Line {
  product_id: string;
  name: string;
  sku: string;
  price: number;
  tax_rate: number;
  quantity: number;
  discount: number;
  discountMode: "amount" | "percent";
  stock: number;
}

function PosPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const { data: settings } = useSettings();
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [discount, setDiscount] = useState("0");
  const [paid, setPaid] = useState("0");
  const [notes, setNotes] = useState("");
  const [newCustomer, setNewCustomer] = useState(false);
  const [newVehicle, setNewVehicle] = useState(false);
  const [labor, setLabor] = useState<{ key: number; description: string; amount: string }[]>([]);
  const [vehicleSearch, setVehicleSearch] = useState("");


  const products = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await api.from("products").select("*").order("name");
      if (error) throw error;
      return data as unknown as Prod[];
    },
  });
  const customers = useQuery({
    queryKey: ["customers"],
    queryFn: async () => (await api.from("customers").select("id,name,code").order("name")).data ?? [],
  });
  const vehicles = useQuery({
    queryKey: ["customer_vehicles"],
    queryFn: async () => (await api.from("customer_vehicles").select("id,name,customer_id,registration_no")).data ?? [],
  });

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (products.data ?? []).filter((p) => p.is_active);
    if (!q) return list.slice(0, 24);
    return list.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)).slice(0, 24);
  }, [products.data, search]);

  const customerVehicles = (vehicles.data ?? []).filter((v) => v.customer_id === customerId);

  // Find a customer by the vehicle number (or by name) and select both in one tap.
  const vehicleMatches = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    const plate = q.replace(/[\s-]/g, "");
    const names = new Map((customers.data ?? []).map((c) => [c.id, c.name as string]));
    return (vehicles.data ?? [])
      .filter((v) => {
        const reg = String(v.registration_no ?? "").toLowerCase();
        return (
          reg.includes(q) ||
          (plate && reg.replace(/[\s-]/g, "").includes(plate)) ||
          String(v.name ?? "").toLowerCase().includes(q) ||
          String(names.get(v.customer_id) ?? "").toLowerCase().includes(q)
        );
      })
      .slice(0, 6)
      .map((v) => ({ ...v, customer_name: names.get(v.customer_id) ?? "Unknown customer" }));
  }, [vehicleSearch, vehicles.data, customers.data]);

  const laborTotal = labor.reduce((s, l) => s + Math.max(num(l.amount), 0), 0);
  const lineDiscount = (l: Line) =>
    l.discountMode === "percent"
      ? Math.min(Math.max((num(l.price) * num(l.quantity) * num(l.discount)) / 100, 0), num(l.price) * num(l.quantity))
      : Math.min(Math.max(num(l.discount), 0), num(l.price) * num(l.quantity));
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity - lineDiscount(l), 0) + laborTotal;
  const taxTotal = taxEnabled ? lines.reduce((s, l) => s + ((l.price * l.quantity - lineDiscount(l)) * l.tax_rate) / 100, 0) : 0;
  const total = Math.max(subtotal - num(discount) + taxTotal, 0);
  const due = Math.max(total - num(paid), 0);

  function addLine(p: Prod) {
    if (num(p.quantity) <= 0) {
      toast.error(`${p.name} is out of stock`);
      return;
    }
    setLines((prev) => {
      const found = prev.find((l) => l.product_id === p.id);
      if (found) {
        if (found.quantity + 1 > num(p.quantity)) {
          toast.error(`Only ${qty(p.quantity)} in stock`);
          return prev;
        }
        return prev.map((l) => (l.product_id === p.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          product_id: p.id,
          name: p.name,
          sku: p.sku,
          price: num(p.sale_price),
          tax_rate: num(p.tax_rate),
          quantity: 1,
          discount: 0,
          discountMode: "amount",
          stock: num(p.quantity),
        },
      ];
    });
  }

  function setQuantity(id: string, value: number) {
    setLines((prev) =>
      prev.map((l) => (l.product_id === id ? { ...l, quantity: Math.max(1, Math.min(value, l.stock)) } : l)),
    );
  }

  const checkout = useMutation({
    mutationFn: async () => {
      if (lines.length === 0) throw new Error("Add at least one item");
      const { data, error } = await api.rpc("create_invoice", {
        payload: {
          customer_id: customerId || null,
          vehicle_id: vehicleId || null,
          invoice_date: toISODate(new Date()),
          tax_enabled: taxEnabled,
          discount: num(discount),
          paid: num(paid),
          method: "cash",
          bank_account_id: null,
          notes: notes || null,
          items: lines.map((l) => ({
            product_id: l.product_id,
            quantity: l.quantity,
            sale_price: l.price,
            discount: lineDiscount(l),
            tax_rate: l.tax_rate,
          })),
          labor: labor
            .filter((l) => num(l.amount) > 0)
            .map((l) => ({ description: l.description.trim() || "Labour", amount: num(l.amount) })),
        },
      });
      if (error) throw error;
      return data as unknown as { invoice_no: string };
    },
    onSuccess: (res) => {
      toast.success(`Invoice ${res?.invoice_no ?? ""} created`);
      setLines([]);
      setLabor([]);
      setDiscount("0");
      setPaid("0");
      setNotes("");
      setVehicleId("");
      void qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can("invoices", "create")) return <NoAccess module="POS Billing" />;

  return (
    <div className="space-y-6">
      <PageHeader title="POS Billing" subtitle="Scan or search parts and bill in seconds" icon={ScanBarcode} />

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <SectionCard
          title="Products"
          bodyClassName="p-4"
          actions={
            <SearchInput value={search} onChange={setSearch} placeholder="Scan barcode or search part…" className="sm:w-80" />
          }
        >
          {products.isLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="shimmer h-24 rounded-xl" />
              ))}
            </div>
          ) : results.length === 0 ? (
            <EmptyState title="No matching parts" description="Try a different name or SKU." />
          ) : (
            <ScrollArea className="h-[420px] pr-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {results.map((p) => {
                  const out = num(p.quantity) <= 0;
                  return (
                    <button
                      key={p.id}
                      onClick={() => addLine(p)}
                      disabled={out}
                      className="card-3d card-3d-hover flex flex-col items-start gap-1 rounded-xl border border-border bg-card p-3 text-left transition-transform duration-200 hover:-translate-y-0.5 disabled:opacity-50"
                    >
                      <span className="line-clamp-2 text-sm font-medium">{p.name}</span>
                      <span className="text-xs text-muted-foreground">{p.sku}</span>
                      <div className="mt-1 flex w-full items-center justify-between">
                        <span className="num text-sm font-semibold text-primary">{money(p.sale_price)}</span>
                        <Badge variant={out ? "destructive" : "secondary"} className="text-[10px]">
                          {out ? "Out" : `${qty(p.quantity)} ${p.unit ?? ""}`}
                        </Badge>
                      </div>
                    </button>
                  );
                })}
              </div>
            </ScrollArea>
          )}
        </SectionCard>

        <div className="space-y-4">
          <Card className="card-3d gap-0 overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="font-semibold">Cart</h3>
              <Badge variant="secondary">{lines.length} items</Badge>
            </div>
            <div className="max-h-[280px] overflow-y-auto">
              {lines.length === 0 ? (
                <EmptyState icon={ShoppingBag} title="Cart is empty" description="Tap a product to add it to the bill." />
              ) : (
                <div className="divide-y divide-border">
                  {lines.map((l) => {
                    const ld = lineDiscount(l);
                    return (
                    <div key={l.product_id} className="px-4 py-3">
                      <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{l.name}</p>
                        <p className="num text-xs text-muted-foreground">
                          {money(l.price)} × {l.quantity} = {money(l.price * l.quantity - ld)}
                        </p>
                        {ld > 0 ? (
                          <p className="num text-[10px] text-primary">Discount −{money(ld)}</p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button variant="outline" size="icon" className="size-7" onClick={() => setQuantity(l.product_id, l.quantity - 1)}>
                          <Minus className="size-3" />
                        </Button>
                        <Input
                          className="num h-7 w-14 text-center"
                          value={l.quantity}
                          onChange={(e) => setQuantity(l.product_id, Number(e.target.value) || 1)}
                        />
                        <Button variant="outline" size="icon" className="size-7" onClick={() => setQuantity(l.product_id, l.quantity + 1)}>
                          <Plus className="size-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          onClick={() => setLines((prev) => prev.filter((x) => x.product_id !== l.product_id))}
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </div>
                      </div>
                      <div className="mt-2 flex items-center gap-2 pl-1">
                        <Tag className="size-3 shrink-0 text-muted-foreground" />
                        <div className="inline-flex rounded-md border border-border text-[11px]">
                          <button
                            type="button"
                            className={`px-2 py-0.5 transition-colors ${l.discountMode === "amount" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
                            onClick={() => setLines((prev) => prev.map((x) => (x.product_id === l.product_id ? { ...x, discountMode: "amount" } : x)))}
                          >
                            Rs
                          </button>
                          <button
                            type="button"
                            className={`px-2 py-0.5 transition-colors ${l.discountMode === "percent" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
                            onClick={() => setLines((prev) => prev.map((x) => (x.product_id === l.product_id ? { ...x, discountMode: "percent" } : x)))}
                          >
                            %
                          </button>
                        </div>
                        <Input
                          type="number"
                          min={0}
                          placeholder="Discount"
                          className="num h-7 w-24"
                          value={l.discount || ""}
                          onChange={(e) =>
                            setLines((prev) => prev.map((x) => (x.product_id === l.product_id ? { ...x, discount: Math.max(Number(e.target.value) || 0, 0) } : x)))
                          }
                        />
                        {l.discountMode === "percent" ? (
                          <span className="num text-[11px] text-muted-foreground">
                            = {money((num(l.price) * num(l.quantity) * num(l.discount)) / 100)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          <Card className="card-3d gap-0 overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="flex items-center gap-2 font-semibold">
                <Wrench className="size-4 text-primary" /> Labour
              </h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setLabor((prev) => [...prev, { key: Date.now() + prev.length, description: "", amount: "" }])}
              >
                <Plus className="mr-1 size-3.5" /> Add labour
              </Button>
            </div>
            {labor.length === 0 ? (
              <p className="px-5 py-4 text-xs text-muted-foreground">No labour charges. Add one or more for fitting, repair or service work.</p>
            ) : (
              <div className="space-y-2 p-4">
                {labor.map((l, idx) => (
                  <div key={l.key} className="flex items-center gap-2">
                    <Input
                      placeholder={`Labour ${idx + 1} — e.g. Oil change, fitting`}
                      value={l.description}
                      onChange={(e) =>
                        setLabor((prev) => prev.map((x) => (x.key === l.key ? { ...x, description: e.target.value } : x)))
                      }
                    />
                    <Input
                      type="number"
                      min={0}
                      placeholder="Amount"
                      className="num w-28"
                      value={l.amount}
                      onChange={(e) =>
                        setLabor((prev) => prev.map((x) => (x.key === l.key ? { ...x, amount: e.target.value } : x)))
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0"
                      aria-label="Remove labour"
                      onClick={() => setLabor((prev) => prev.filter((x) => x.key !== l.key))}
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                ))}
                <div className="flex justify-between pt-1 text-sm">
                  <span className="text-muted-foreground">Labour total</span>
                  <span className="num font-medium">{money(laborTotal)}</span>
                </div>
              </div>
            )}
          </Card>

          <SectionCard title="Billing" bodyClassName="space-y-4 p-5">
            <div className="space-y-2">
              <Label htmlFor="vehicle-lookup">Find customer by vehicle no.</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="vehicle-lookup"
                  className="pl-9"
                  placeholder="e.g. LEA-1234, or customer name"
                  value={vehicleSearch}
                  onChange={(e) => setVehicleSearch(e.target.value)}
                />
              </div>
              {vehicleSearch.trim().length >= 2 ? (
                vehicleMatches.length ? (
                  <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                    {vehicleMatches.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                        onClick={() => {
                          setCustomerId(v.customer_id);
                          setVehicleId(v.id);
                          setVehicleSearch("");
                          toast.success(`${v.customer_name} · ${v.registration_no ?? v.name} selected`);
                        }}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{v.customer_name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{v.name}</span>
                        </span>
                        <Badge variant="secondary" className="num shrink-0">
                          {v.registration_no ?? "No reg."}
                        </Badge>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No vehicle or customer matches “{vehicleSearch.trim()}”.</p>
                )
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Customer</Label>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() => setNewCustomer(true)}
                  >
                    <UserPlus className="mr-1 size-3.5" /> New customer
                  </Button>
                </div>
                <Select
                  value={customerId}
                  onValueChange={(v) => {
                    setCustomerId(v);
                    setVehicleId("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Walk-in customer" />
                  </SelectTrigger>
                  <SelectContent>
                    {(customers.data ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Vehicle</Label>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    disabled={!customerId}
                    onClick={() => setNewVehicle(true)}
                  >
                    <CarFront className="mr-1 size-3.5" /> Add vehicle
                  </Button>
                </div>
                <Select value={vehicleId} onValueChange={setVehicleId} disabled={!customerId}>
                  <SelectTrigger>
                    <SelectValue placeholder={customerId ? "Optional" : "Select a customer first"} />
                  </SelectTrigger>
                  <SelectContent>
                    {customerVehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.name} {v.registration_no ? `(${v.registration_no})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {customerId && customerVehicles.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No vehicle found for this customer — add one above.</p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label>Invoice discount</Label>
                <Input type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Amount received</Label>
                <Input type="number" value={paid} onChange={(e) => setPaid(e.target.value)} />
              </div>
              <div className="flex items-center gap-3 sm:col-span-2">
                <Switch checked={taxEnabled} onCheckedChange={setTaxEnabled} />
                <Label>Apply tax {settings?.default_tax_rate ? `(default ${settings.default_tax_rate}%)` : ""}</Label>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Notes</Label>
                <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl bg-secondary/60 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="num">{money(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tax</span>
                <span className="num">{money(taxTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="num">-{money(num(discount))}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
                <span>Total</span>
                <span className="num text-primary">{money(total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Balance due</span>
                <span className="num">{money(due)}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => { setLines([]); setLabor([]); }} disabled={lines.length === 0 && labor.length === 0}>
                Clear
              </Button>
              <Button className="flex-1" onClick={() => checkout.mutate()} disabled={checkout.isPending || (lines.length === 0 && laborTotal === 0)}>
                Complete sale
              </Button>
            </div>
          </SectionCard>
        </div>
      </div>

      <QuickCustomerDialog
        open={newCustomer}
        onOpenChange={setNewCustomer}
        onCreated={(c) => {
          setCustomerId(c.id);
          setVehicleId("");
        }}
      />
      <QuickVehicleDialog
        open={newVehicle}
        onOpenChange={setNewVehicle}
        customerId={customerId}
        customerName={(customers.data ?? []).find((c) => c.id === customerId)?.name}
        onCreated={(v) => setVehicleId(v.id)}
      />
    </div>

  );
}
