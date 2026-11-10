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
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Wallet, Pencil, Plus, Trash2, Download } from "lucide-react";
import { downloadCsv } from "@/lib/export";
import { money, num, formatDate, toISODate } from "@/lib/format";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";

export const Route = createFileRoute("/_protected/expenses")({
  head: () => ({
    meta: [
      { title: "Expenses — AutoParts POS" },
      { name: "description", content: "Record shop expenses by category, method and bank account." },
      { property: "og:title", content: "Expenses — AutoParts POS" },
      { property: "og:description", content: "Record shop expenses by category, method and bank account." },
    ],
  }),
  component: ExpensesPage,
});

interface Expense {
  id: string;
  title: string;
  category_id: string | null;
  amount: number;
  expense_date: string;
  method: string | null;
  bank_account_id: string | null;
  reference: string | null;
  description: string | null;
}

const EMPTY = {
  title: "",
  category_id: "",
  amount: "",
  expense_date: toISODate(new Date()),
  method: "cash",
  bank_account_id: "",
  reference: "",
  description: "",
};

const PAGE_SIZE = 12;

function ExpensesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState("");

  const expenses = useQuery({
    queryKey: ["expenses"],
    queryFn: async () => {
      const { data, error } = await api.from("expenses").select("*").order("expense_date", { ascending: false });
      if (error) throw error;
      return data as unknown as Expense[];
    },
  });
  const categories = useQuery({
    queryKey: ["expense_categories"],
    queryFn: async () => (await api.from("expense_categories").select("id,name").order("name")).data ?? [],
  });
  const banks = useQuery({
    queryKey: ["bank_accounts"],
    queryFn: async () => (await api.from("bank_accounts").select("id,bank_name,account_title")).data ?? [],
  });

  const category = (id: string | null) => categories.data?.find((c) => c.id === id)?.name ?? "Uncategorised";

  const all = expenses.data ?? [];
  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return all.filter((e) => !q || e.title.toLowerCase().includes(q) || category(e.category_id).toLowerCase().includes(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, search, categories.data]);
  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalSpend = rows.reduce((s, e) => s + num(e.amount), 0);
  const thisMonth = all
    .filter((e) => e.expense_date.slice(0, 7) === toISODate(new Date()).slice(0, 7))
    .reduce((s, e) => s + num(e.amount), 0);
  const selection = useSelection(rows);

  const save = useMutation({
    mutationFn: async () => {
      if (!form.title.trim()) throw new Error("Title is required");
      if (num(form.amount) <= 0) throw new Error("Amount must be greater than zero");
      const payload = {
        title: form.title.trim(),
        category_id: form.category_id || null,
        amount: num(form.amount),
        expense_date: form.expense_date,
        method: form.method,
        bank_account_id: form.bank_account_id || null,
        reference: form.reference.trim() || null,
        description: form.description.trim() || null,
      };
      if (editing) {
        const { error } = await api.from("expenses").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await api.from("expenses").insert(payload);
        if (error) throw error;
        if (payload.bank_account_id) {
          await api.from("bank_transactions").insert({
            bank_account_id: payload.bank_account_id,
            txn_date: payload.expense_date,
            type: "debit",
            amount: payload.amount,
            description: payload.title,
            reference: payload.reference,
            method: payload.method,
            ref_type: "expense",
          });
        }
      }
    },
    onSuccess: () => {
      toast.success(editing ? "Expense updated" : "Expense recorded");
      setOpen(false);
      void qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addCategory = useMutation({
    mutationFn: async () => {
      if (!catName.trim()) throw new Error("Enter a category name");
      const { error } = await api.from("expense_categories").insert({ name: catName.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Category added");
      setCatOpen(false);
      setCatName("");
      void qc.invalidateQueries({ queryKey: ["expense_categories"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await api.from("expenses").delete().in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Expense(s) deleted");
      selection.clear();
      void qc.invalidateQueries({ queryKey: ["expenses"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const csvColumns = [
    { key: "date", label: "Date", value: (r: Expense) => r.expense_date },
    { key: "title", label: "Title", value: (r: Expense) => r.title },
    { key: "category", label: "Category", value: (r: Expense) => category(r.category_id) },
    { key: "amount", label: "Amount", value: (r: Expense) => r.amount },
    { key: "method", label: "Method", value: (r: Expense) => r.method ?? "" },
  ];

  if (!can("expenses", "view")) return <NoAccess module="Expenses" />;

  function openNew() {
    setEditing(null);
    setForm({ ...EMPTY });
    setOpen(true);
  }
  function openEdit(e: Expense) {
    setEditing(e);
    setForm({
      title: e.title,
      category_id: e.category_id ?? "",
      amount: String(e.amount),
      expense_date: e.expense_date,
      method: e.method ?? "cash",
      bank_account_id: e.bank_account_id ?? "",
      reference: e.reference ?? "",
      description: e.description ?? "",
    });
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses"
        subtitle="Every rupee going out of the shop"
        icon={Wallet}
        actions={
          <>
            <Button variant="outline" onClick={() => setCatOpen(true)}>
              <Plus className="mr-2 size-4" /> Category
            </Button>
            {can("expenses", "export") ? (
              <Button
                variant="outline"
                onClick={() =>
                  downloadCsv("expenses", rows, [
                    { key: "date", label: "Date", value: (r) => r.expense_date },
                    { key: "title", label: "Title", value: (r) => r.title },
                    { key: "category", label: "Category", value: (r) => category(r.category_id) },
                    { key: "amount", label: "Amount", value: (r) => r.amount },
                    { key: "method", label: "Method", value: (r) => r.method ?? "" },
                  ])
                }
              >
                <Download className="mr-2 size-4" /> Export
              </Button>
            ) : null}
            {can("expenses", "create") ? (
              <Button onClick={openNew}>
                <Plus className="mr-2 size-4" /> Add Expense
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Records" value={all.length} icon={Wallet} tone="brand" loading={expenses.isLoading} />
        <StatCard label="This month" value={money(thisMonth)} tone="warning" loading={expenses.isLoading} />
        <StatCard label="Filtered total" value={money(totalSpend)} tone="danger" loading={expenses.isLoading} />
      </div>

      <SectionCard
        title={`${rows.length} expense${rows.length === 1 ? "" : "s"}`}
        bodyClassName="p-0"
        actions={
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search title, category…"
          />
        }
      >
        {expenses.isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : rows.length === 0 ? (
          <EmptyState title="No expenses yet" description="Log rent, utilities, salaries and other costs." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <SelectAllBox selection={selection} rows={paged} />
                  </TableHead>
                  <TableHead>Expense</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((e) => (
                  <TableRow key={e.id} data-state={selection.has(e.id) ? "selected" : undefined}>
                    <TableCell>
                      <RowBox selection={selection} id={e.id} />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{e.title}</div>
                      <div className="text-xs text-muted-foreground">{formatDate(e.expense_date)}</div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{category(e.category_id)}</TableCell>
                    <TableCell className="text-sm capitalize text-muted-foreground">{e.method ?? "—"}</TableCell>
                    <TableCell className="num text-right font-medium">{money(e.amount)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {can("expenses", "edit") ? (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(e)} title="Edit">
                            <Pencil className="size-4" />
                          </Button>
                        ) : null}
                        {can("expenses", "delete") ? (
                          <Button variant="ghost" size="icon" onClick={() => setDeleteIds([e.id])} title="Delete">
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
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit expense" : "Add expense"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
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
              <Label>Amount</Label>
              <Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Date</Label>
              <Input type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Method</Label>
              <Select value={form.method} onValueChange={(v) => setForm({ ...form, method: v })}>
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
            {form.method !== "cash" ? (
              <div className="space-y-2 sm:col-span-2">
                <Label>Bank account</Label>
                <Select value={form.bank_account_id} onValueChange={(v) => setForm({ ...form, bank_account_id: v })}>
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
            <div className="space-y-2 sm:col-span-2">
              <Label>Reference</Label>
              <Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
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
              {editing ? "Save changes" : "Add expense"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>New expense category</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Name</Label>
            <Input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Rent, Utilities…" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCatOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => addCategory.mutate()} disabled={addCategory.isPending}>
              Add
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
            hidden: !can("expenses", "export"),
            onClick: () => downloadCsv("expenses", selection.selectedRows, csvColumns),
          },
          {
            label: "Download",
            icon: <Download className="size-4" />,
            hidden: !can("expenses", "export"),
            onClick: () => downloadCsv("expenses-selected", selection.selectedRows, csvColumns),
          },
          {
            label: "Delete",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !can("expenses", "delete"),
            onClick: () => setDeleteIds(selection.ids),
          },
        ]}
      />

      <ConfirmDialog
        open={!!deleteIds}
        onOpenChange={(o) => !o && setDeleteIds(null)}
        title={`Delete ${deleteIds?.length ?? 0} expense(s)?`}
        description="This removes the expense record(s) permanently."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteIds) remove.mutate(deleteIds);
          setDeleteIds(null);
        }}
      />
    </div>
  );
}
