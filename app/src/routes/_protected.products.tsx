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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Package, Pencil, Plus, Trash2, Download, PackagePlus, AlertTriangle, Boxes } from "lucide-react";
import { downloadCsv } from "@/lib/export";
import { money, qty, num } from "@/lib/format";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";

export const Route = createFileRoute("/_protected/products")({
  head: () => ({
    meta: [
      { title: "Stock & Products — AutoParts POS" },
      { name: "description", content: "Manage spare-part inventory, pricing, stock levels and adjustments." },
      { property: "og:title", content: "Stock & Products — AutoParts POS" },
      { property: "og:description", content: "Manage spare-part inventory, pricing, stock levels and adjustments." },
    ],
  }),
  component: ProductsPage,
});

interface Product {
  id: string;
  name: string;
  sku: string;
  description: string | null;
  brand_id: string | null;
  category_id: string | null;
  cost_price: number;
  sale_price: number;
  tax_rate: number;
  quantity: number;
  alert_level: number;
  unit: string | null;
  location: string | null;
  is_active: boolean;
}

const EMPTY = {
  name: "",
  sku: "",
  description: "",
  brand_id: "",
  category_id: "",
  cost_price: "0",
  sale_price: "0",
  tax_rate: "0",
  alert_level: "5",
  unit: "pcs",
  location: "",
  is_active: true,
};

const PAGE_SIZE = 12;

function ProductsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [adjust, setAdjust] = useState<Product | null>(null);
  const [adjustQty, setAdjustQty] = useState("0");
  const [adjustNote, setAdjustNote] = useState("");

  const products = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await api.from("products").select("*").order("name");
      if (error) throw error;
      return data as unknown as Product[];
    },
  });
  const brands = useQuery({
    queryKey: ["brands"],
    queryFn: async () => (await api.from("brands").select("id,name").order("name")).data ?? [],
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await api.from("categories").select("id,name").order("name")).data ?? [],
  });

  const brandName = (id: string | null) => brands.data?.find((b) => b.id === id)?.name ?? "—";
  const catName = (id: string | null) => categories.data?.find((c) => c.id === id)?.name ?? "—";

  const all = products.data ?? [];
  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return all.filter((p) => {
      const matches =
        !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.location ?? "").toLowerCase().includes(q);
      if (!matches) return false;
      if (filter === "low") return num(p.quantity) > 0 && num(p.quantity) <= num(p.alert_level);
      if (filter === "out") return num(p.quantity) <= 0;
      if (filter === "inactive") return !p.is_active;
      return true;
    });
  }, [all, search, filter]);

  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const stockValue = all.reduce((s, p) => s + num(p.quantity) * num(p.cost_price), 0);
  const lowCount = all.filter((p) => num(p.quantity) > 0 && num(p.quantity) <= num(p.alert_level)).length;
  const outCount = all.filter((p) => num(p.quantity) <= 0).length;
  const selection = useSelection(rows);

  const csvColumns = [
    { key: "sku", label: "SKU", value: (r: Product) => r.sku },
    { key: "name", label: "Name", value: (r: Product) => r.name },
    { key: "brand", label: "Brand", value: (r: Product) => brandName(r.brand_id) },
    { key: "category", label: "Category", value: (r: Product) => catName(r.category_id) },
    { key: "cost", label: "Cost", value: (r: Product) => r.cost_price },
    { key: "sale", label: "Sale", value: (r: Product) => r.sale_price },
    { key: "qty", label: "Quantity", value: (r: Product) => r.quantity },
  ];

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name.trim() || !form.sku.trim()) throw new Error("Name and SKU are required");
      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim(),
        description: form.description.trim() || null,
        brand_id: form.brand_id || null,
        category_id: form.category_id || null,
        cost_price: num(form.cost_price),
        sale_price: num(form.sale_price),
        tax_rate: num(form.tax_rate),
        alert_level: num(form.alert_level),
        unit: form.unit.trim() || "pcs",
        location: form.location.trim() || null,
        is_active: form.is_active,
      };
      if (editing) {
        const { error } = await api.from("products").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await api.from("products").insert(payload);
        if (error) throw error;
      }
      await api.rpc("log_audit", {
        _action: editing ? "update" : "create",
        _module: "products",
        _reference: payload.sku,
      });
    },
    onSuccess: () => {
      toast.success(editing ? "Product updated" : "Product added");
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await api.from("products").delete().in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Product(s) deleted");
      selection.clear();
      void qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const applyAdjust = useMutation({
    mutationFn: async () => {
      if (!adjust) return;
      const delta = num(adjustQty);
      if (!delta) throw new Error("Enter a non-zero quantity");
      const { error } = await api.from("stock_transactions").insert({
        product_id: adjust.id,
        type: "adjustment",
        quantity: delta,
        unit_cost: adjust.cost_price,
        reference: adjust.sku,
        note: adjustNote.trim() || "Manual stock adjustment",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Stock adjusted");
      setAdjust(null);
      setAdjustQty("0");
      setAdjustNote("");
      void qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can("products", "view")) return <NoAccess module="Stock" />;

  function openNew() {
    setEditing(null);
    setForm({ ...EMPTY });
    setOpen(true);
  }
  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku,
      description: p.description ?? "",
      brand_id: p.brand_id ?? "",
      category_id: p.category_id ?? "",
      cost_price: String(p.cost_price),
      sale_price: String(p.sale_price),
      tax_rate: String(p.tax_rate),
      alert_level: String(p.alert_level),
      unit: p.unit ?? "pcs",
      location: p.location ?? "",
      is_active: p.is_active,
    });
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock & Products"
        subtitle="Your full spare-parts catalogue with live stock levels"
        icon={Package}
        actions={
          <>
            {can("products", "export") ? (
              <Button
                variant="outline"
                onClick={() =>
                  downloadCsv("products", rows, csvColumns)
                }
              >
                <Download className="mr-2 size-4" /> Export
              </Button>
            ) : null}
            {can("products", "create") ? (
              <Button onClick={openNew}>
                <Plus className="mr-2 size-4" /> Add Product
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total products" value={all.length} icon={Boxes} tone="brand" loading={products.isLoading} />
        <StatCard label="Stock value (cost)" value={money(stockValue)} icon={PackagePlus} tone="info" loading={products.isLoading} />
        <StatCard label="Low stock" value={lowCount} icon={AlertTriangle} tone="warning" loading={products.isLoading} />
        <StatCard label="Out of stock" value={outCount} icon={AlertTriangle} tone="danger" loading={products.isLoading} />
      </div>

      <SectionCard
        title={`${rows.length} product${rows.length === 1 ? "" : "s"}`}
        bodyClassName="p-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={filter}
              onValueChange={(v) => {
                setFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All stock</SelectItem>
                <SelectItem value="low">Low stock</SelectItem>
                <SelectItem value="out">Out of stock</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search name, SKU, rack…"
            />
          </div>
        }
      >
        {products.isLoading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : rows.length === 0 ? (
          <EmptyState title="No products found" description="Add your first spare part to start selling." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <SelectAllBox selection={selection} rows={paged} />
                  </TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Brand / Category</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Sale</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((p) => {
                  const q = num(p.quantity);
                  const status = q <= 0 ? "out" : q <= num(p.alert_level) ? "low" : "in_stock";
                  return (
                    <TableRow key={p.id} className="transition-colors" data-state={selection.has(p.id) ? "selected" : undefined}>
                      <TableCell>
                        <RowBox selection={selection} id={p.id} />
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.sku}
                          {p.location ? ` • ${p.location}` : ""}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {brandName(p.brand_id)}
                        <div className="text-xs">{catName(p.category_id)}</div>
                      </TableCell>
                      <TableCell className="num text-right">{money(p.cost_price)}</TableCell>
                      <TableCell className="num text-right font-medium">{money(p.sale_price)}</TableCell>
                      <TableCell className="num text-right">
                        {qty(p.quantity)} {p.unit ?? ""}
                      </TableCell>
                      <TableCell>
                        <StatusPill status={status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {can("products", "edit") ? (
                            <>
                              <Button variant="ghost" size="icon" onClick={() => setAdjust(p)} title="Adjust stock">
                                <PackagePlus className="size-4" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => openEdit(p)} title="Edit">
                                <Pencil className="size-4" />
                              </Button>
                            </>
                          ) : null}
                          {can("products", "delete") ? (
                            <Button variant="ghost" size="icon" onClick={() => setDeleteIds([p.id])} title="Delete">
                              <Trash2 className="size-4 text-destructive" />
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} />
          </div>
        )}
      </SectionCard>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit product" : "Add product"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>SKU / Barcode</Label>
              <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Rack / Location</Label>
              <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Brand</Label>
              <Select value={form.brand_id} onValueChange={(v) => setForm({ ...form, brand_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select brand" />
                </SelectTrigger>
                <SelectContent>
                  {(brands.data ?? []).map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={form.category_id} onValueChange={(v) => setForm({ ...form, category_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {(categories.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Cost price</Label>
              <Input type="number" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Sale price</Label>
              <Input type="number" value={form.sale_price} onChange={(e) => setForm({ ...form, sale_price: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Tax rate (%)</Label>
              <Input type="number" value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Low-stock alert level</Label>
              <Input type="number" value={form.alert_level} onChange={(e) => setForm({ ...form, alert_level: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Unit</Label>
              <Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </div>
            <div className="flex items-center gap-3 pt-6">
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
              <Label>Active</Label>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {editing ? "Save changes" : "Add product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!adjust} onOpenChange={(o) => !o && setAdjust(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Adjust stock — {adjust?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Current quantity: <span className="num font-medium text-foreground">{qty(adjust?.quantity ?? 0)}</span>. Use a
              negative number to reduce stock.
            </p>
            <div className="space-y-2">
              <Label>Quantity change</Label>
              <Input type="number" value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Reason</Label>
              <Input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder="Damaged, recount, return…" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjust(null)}>
              Cancel
            </Button>
            <Button onClick={() => applyAdjust.mutate()} disabled={applyAdjust.isPending}>
              Apply adjustment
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
            hidden: !can("products", "export"),
            onClick: () => downloadCsv("products", selection.selectedRows, csvColumns),
          },
          {
            label: "Download",
            icon: <Download className="size-4" />,
            hidden: !can("products", "export"),
            onClick: () => downloadCsv("products-selected", selection.selectedRows, csvColumns),
          },
          {
            label: "Delete",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !can("products", "delete"),
            onClick: () => setDeleteIds(selection.ids),
          },
        ]}
      />

      <ConfirmDialog
        open={!!deleteIds}
        onOpenChange={(o) => !o && setDeleteIds(null)}
        title={`Delete ${deleteIds?.length ?? 0} record(s)?`}
        description="This permanently removes the product(s). Products used on invoices cannot be deleted."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteIds) remove.mutate(deleteIds);
          setDeleteIds(null);
        }}
      />
    </div>
  );
}
