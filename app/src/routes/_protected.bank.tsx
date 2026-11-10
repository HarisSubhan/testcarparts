import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import {
  PageHeader,
  SectionCard,
  TableSkeleton,
  EmptyState,
  NoAccess,
  StatCard,
  SearchInput,
  Pager,
} from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { Landmark, Plus, Download, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { downloadCsv } from "@/lib/export";
import { money, num, formatDate, toISODate } from "@/lib/format";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";

export const Route = createFileRoute("/_protected/bank")({
  head: () => ({
    meta: [
      { title: "Bank & Cash — AutoParts POS" },
      { name: "description", content: "Bank accounts, deposits, withdrawals and live balances for your business." },
      { property: "og:title", content: "Bank & Cash — AutoParts POS" },
      { property: "og:description", content: "Bank accounts, deposits, withdrawals and live balances." },
    ],
  }),
  component: BankPage,
});

interface Account {
  id: string;
  bank_name: string;
  account_title: string;
  account_number: string | null;
  branch: string | null;
  opening_balance: number;
  is_active: boolean;
}

interface Txn {
  id: string;
  bank_account_id: string;
  txn_date: string;
  type: string;
  amount: number;
  description: string | null;
  reference: string | null;
  method: string | null;
}

const PAGE_SIZE = 15;

function BankPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [accountFilter, setAccountFilter] = useState("all");
  const [openAccount, setOpenAccount] = useState(false);
  const [openTxn, setOpenTxn] = useState(false);
  const [acc, setAcc] = useState({ bank_name: "", account_title: "", account_number: "", branch: "", opening_balance: "0" });
  const [txn, setTxn] = useState({
    bank_account_id: "",
    type: "credit",
    amount: "",
    txn_date: toISODate(new Date()),
    description: "",
    reference: "",
    method: "bank",
  });

  const accounts = useQuery({
    queryKey: ["bank_accounts"],
    queryFn: async () => {
      const { data, error } = await api.from("bank_accounts").select("*").order("bank_name");
      if (error) throw error;
      return data as unknown as Account[];
    },
  });
  const txns = useQuery({
    queryKey: ["bank_transactions"],
    queryFn: async () => {
      const { data, error } = await api
        .from("bank_transactions")
        .select("*")
        .order("txn_date", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data as unknown as Txn[];
    },
  });

  const accName = (id: string) => {
    const a = accounts.data?.find((x) => x.id === id);
    return a ? `${a.bank_name} — ${a.account_title}` : "—";
  };

  const balances = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of accounts.data ?? []) map.set(a.id, num(a.opening_balance));
    for (const t of txns.data ?? []) {
      const cur = map.get(t.bank_account_id) ?? 0;
      map.set(t.bank_account_id, t.type === "credit" ? cur + num(t.amount) : cur - num(t.amount));
    }
    return map;
  }, [accounts.data, txns.data]);

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return (txns.data ?? []).filter((t) => {
      if (accountFilter !== "all" && t.bank_account_id !== accountFilter) return false;
      return !q || (t.description ?? "").toLowerCase().includes(q) || (t.reference ?? "").toLowerCase().includes(q);
    });
  }, [txns.data, search, accountFilter]);
  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalBalance = Array.from(balances.values()).reduce((s, v) => s + v, 0);
  const selection = useSelection(rows);

  const csvColumns = [
    { key: "date", label: "Date", value: (r: Txn) => r.txn_date },
    { key: "account", label: "Account", value: (r: Txn) => accName(r.bank_account_id) },
    { key: "type", label: "Type", value: (r: Txn) => r.type },
    { key: "amount", label: "Amount", value: (r: Txn) => r.amount },
    { key: "desc", label: "Description", value: (r: Txn) => r.description ?? "" },
  ];

  const saveAccount = useMutation({
    mutationFn: async () => {
      if (!acc.bank_name.trim() || !acc.account_title.trim()) throw new Error("Bank name and account title are required");
      const { error } = await api.from("bank_accounts").insert({
        bank_name: acc.bank_name.trim(),
        account_title: acc.account_title.trim(),
        account_number: acc.account_number.trim() || null,
        branch: acc.branch.trim() || null,
        opening_balance: num(acc.opening_balance),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Account added");
      setOpenAccount(false);
      setAcc({ bank_name: "", account_title: "", account_number: "", branch: "", opening_balance: "0" });
      void qc.invalidateQueries({ queryKey: ["bank_accounts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveTxn = useMutation({
    mutationFn: async () => {
      if (!txn.bank_account_id) throw new Error("Select an account");
      if (num(txn.amount) <= 0) throw new Error("Enter an amount");
      const { error } = await api.from("bank_transactions").insert({
        bank_account_id: txn.bank_account_id,
        txn_date: txn.txn_date,
        type: txn.type,
        amount: num(txn.amount),
        description: txn.description.trim() || null,
        reference: txn.reference.trim() || null,
        method: txn.method,
        ref_type: "manual",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Transaction recorded");
      setOpenTxn(false);
      setTxn({ ...txn, amount: "", description: "", reference: "" });
      void qc.invalidateQueries({ queryKey: ["bank_transactions"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can("bank", "view")) return <NoAccess module="Bank" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bank & Cash"
        subtitle="Accounts, deposits, withdrawals and running balances"
        icon={Landmark}
        actions={
          <>
            {can("bank", "export") ? (
              <Button
                variant="outline"
                onClick={() =>
                  downloadCsv("bank-transactions", rows, [
                    { key: "date", label: "Date", value: (r) => r.txn_date },
                    { key: "account", label: "Account", value: (r) => accName(r.bank_account_id) },
                    { key: "type", label: "Type", value: (r) => r.type },
                    { key: "amount", label: "Amount", value: (r) => r.amount },
                    { key: "desc", label: "Description", value: (r) => r.description ?? "" },
                  ])
                }
              >
                <Download className="mr-2 size-4" /> Export
              </Button>
            ) : null}
            {can("bank", "create") ? (
              <>
                <Button variant="outline" onClick={() => setOpenAccount(true)}>
                  <Plus className="mr-2 size-4" /> Account
                </Button>
                <Button onClick={() => setOpenTxn(true)}>
                  <Plus className="mr-2 size-4" /> Transaction
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total balance" value={money(totalBalance)} icon={Landmark} tone="brand" loading={accounts.isLoading} />
        {(accounts.data ?? []).slice(0, 3).map((a) => (
          <StatCard key={a.id} label={`${a.bank_name}`} value={money(balances.get(a.id) ?? 0)} hint={a.account_title} tone="info" />
        ))}
      </div>

      {(accounts.data ?? []).length > 3 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(accounts.data ?? []).slice(3).map((a) => (
            <Card key={a.id} className="card-3d p-4">
              <p className="text-sm font-medium">{a.bank_name}</p>
              <p className="text-xs text-muted-foreground">{a.account_title}</p>
              <p className="num mt-2 text-xl font-semibold">{money(balances.get(a.id) ?? 0)}</p>
            </Card>
          ))}
        </div>
      ) : null}

      <SectionCard
        title="Transactions"
        bodyClassName="p-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={accountFilter}
              onValueChange={(v) => {
                setAccountFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All accounts</SelectItem>
                {(accounts.data ?? []).map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.bank_name} — {a.account_title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <SearchInput value={search} onChange={setSearch} placeholder="Search description, reference…" />
          </div>
        }
      >
        {txns.isLoading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : rows.length === 0 ? (
          <EmptyState title="No transactions" description="Payments and manual entries will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <SelectAllBox selection={selection} rows={paged} />
                  </TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                  <TableHead className="text-right">Debit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((t) => (
                  <TableRow key={t.id} data-state={selection.has(t.id) ? "selected" : undefined}>
                    <TableCell>
                      <RowBox selection={selection} id={t.id} />
                    </TableCell>
                    <TableCell className="text-sm">{formatDate(t.txn_date)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{accName(t.bank_account_id)}</TableCell>
                    <TableCell className="text-sm">
                      <div className="flex items-center gap-2">
                        {t.type === "credit" ? (
                          <ArrowDownLeft className="size-4 text-success" />
                        ) : (
                          <ArrowUpRight className="size-4 text-destructive" />
                        )}
                        <span>{t.description ?? t.reference ?? "—"}</span>
                      </div>
                    </TableCell>
                    <TableCell className="num text-right text-success">{t.type === "credit" ? money(t.amount) : "—"}</TableCell>
                    <TableCell className="num text-right text-destructive">{t.type === "debit" ? money(t.amount) : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} />
          </div>
        )}
      </SectionCard>

      <Dialog open={openAccount} onOpenChange={setOpenAccount}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New bank account</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Bank name</Label>
              <Input value={acc.bank_name} onChange={(e) => setAcc({ ...acc, bank_name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Account title</Label>
              <Input value={acc.account_title} onChange={(e) => setAcc({ ...acc, account_title: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Account number</Label>
              <Input value={acc.account_number} onChange={(e) => setAcc({ ...acc, account_number: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Branch</Label>
              <Input value={acc.branch} onChange={(e) => setAcc({ ...acc, branch: e.target.value })} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Opening balance</Label>
              <Input
                type="number"
                value={acc.opening_balance}
                onChange={(e) => setAcc({ ...acc, opening_balance: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenAccount(false)}>
              Cancel
            </Button>
            <Button onClick={() => saveAccount.mutate()} disabled={saveAccount.isPending}>
              Add account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={openTxn} onOpenChange={setOpenTxn}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New transaction</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Account</Label>
              <Select value={txn.bank_account_id} onValueChange={(v) => setTxn({ ...txn, bank_account_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {(accounts.data ?? []).map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.bank_name} — {a.account_title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={txn.type} onValueChange={(v) => setTxn({ ...txn, type: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="credit">Deposit (credit)</SelectItem>
                  <SelectItem value="debit">Withdrawal (debit)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Amount</Label>
              <Input type="number" value={txn.amount} onChange={(e) => setTxn({ ...txn, amount: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Date</Label>
              <Input type="date" value={txn.txn_date} onChange={(e) => setTxn({ ...txn, txn_date: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Reference</Label>
              <Input value={txn.reference} onChange={(e) => setTxn({ ...txn, reference: e.target.value })} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Description</Label>
              <Input value={txn.description} onChange={(e) => setTxn({ ...txn, description: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenTxn(false)}>
              Cancel
            </Button>
            <Button onClick={() => saveTxn.mutate()} disabled={saveTxn.isPending}>
              Save transaction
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
            hidden: !can("bank", "export"),
            onClick: () => downloadCsv("bank-transactions", selection.selectedRows, csvColumns),
          },
          {
            label: "Download",
            icon: <Download className="size-4" />,
            hidden: !can("bank", "export"),
            onClick: () => downloadCsv("bank-transactions-selected", selection.selectedRows, csvColumns),
          },
        ]}
      />
    </div>
  );
}
