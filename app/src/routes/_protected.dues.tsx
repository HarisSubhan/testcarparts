import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader, SectionCard, SearchInput, StatCard, TableSkeleton, EmptyState, NoAccess, StatusPill } from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { HandCoins, Download, Wallet, AlertTriangle, CircleDollarSign } from "lucide-react";
import { money, num, formatDate, toISODate } from "@/lib/format";
import { downloadCsv } from "@/lib/export";

export const Route = createFileRoute("/_protected/dues")({
  head: () => ({
    meta: [
      { title: "Dues & Payments — AutoParts POS" },
      { name: "description", content: "Track unpaid and partially paid invoices and purchases, and close them by recording cash payments." },
      { property: "og:title", content: "Dues & Payments — AutoParts POS" },
      { property: "og:description", content: "Receivables and payables with one-click settlement." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DuesPage,
});

interface Doc {
  id: string;
  no: string;
  party_id: string | null;
  date: string;
  total: number;
  paid: number;
  due: number;
  payment_status: string;
}

function DuesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [mode, setMode] = useState<"receivable" | "payable">("receivable");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [party, setParty] = useState("all");
  const [settle, setSettle] = useState<Doc | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const customers = useQuery({
    queryKey: ["customers"],
    queryFn: async () => (await api.from("customers").select("id,name,code").order("name")).data ?? [],
  });
  const suppliers = useQuery({
    queryKey: ["suppliers"],
    queryFn: async () => (await api.from("suppliers").select("id,name,code").order("name")).data ?? [],
  });

  const invoices = useQuery({
    queryKey: ["invoices"],
    queryFn: async () =>
      (await api.from("invoices").select("*").order("invoice_date", { ascending: false })).data ?? [],
  });
  const purchases = useQuery({
    queryKey: ["purchases"],
    queryFn: async () =>
      (await api.from("purchases").select("*").order("purchase_date", { ascending: false })).data ?? [],
  });

  const isRec = mode === "receivable";
  const parties = isRec ? (customers.data ?? []) : (suppliers.data ?? []);
  const partyName = (id: string | null) => parties.find((p) => p.id === id)?.name ?? "Walk-in";

  const docs: Doc[] = useMemo(() => {
    const source = isRec
      ? (invoices.data ?? []).map((i) => ({
          id: i.id as string,
          no: i.invoice_no as string,
          party_id: (i.customer_id as string | null) ?? null,
          date: i.invoice_date as string,
          total: num(i.total),
          paid: num(i.paid),
          due: num(i.due),
          payment_status: (i.payment_status as string) ?? "due",
          status: (i.status as string) ?? "completed",
        }))
      : (purchases.data ?? []).map((p) => ({
          id: p.id as string,
          no: p.purchase_no as string,
          party_id: (p.supplier_id as string | null) ?? null,
          date: p.purchase_date as string,
          total: num(p.total),
          paid: num(p.paid),
          due: num(p.due),
          payment_status: (p.payment_status as string) ?? "due",
          status: (p.status as string) ?? "completed",
        }));
    return source.filter((d) => d.status !== "cancelled" && d.due > 0);
  }, [invoices.data, purchases.data, isRec]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((d) => {
      if (status !== "all" && d.payment_status !== status) return false;
      if (party !== "all" && d.party_id !== party) return false;
      if (!q) return true;
      return d.no.toLowerCase().includes(q) || partyName(d.party_id).toLowerCase().includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docs, search, status, party, parties]);

  const totalDue = rows.reduce((s, d) => s + d.due, 0);
  const partial = rows.filter((d) => d.payment_status === "partial").length;
  const loading = isRec ? invoices.isLoading : purchases.isLoading;

  const pay = useMutation({
    mutationFn: async () => {
      if (!settle) return;
      const value = num(amount);
      if (value <= 0) throw new Error("Enter an amount greater than zero");
      if (value > settle.due) throw new Error(`Amount cannot exceed the balance of ${money(settle.due)}`);
      if (!settle.party_id) throw new Error("Walk-in records cannot carry a credit balance");
      const payload = {
        [isRec ? "customer_id" : "supplier_id"]: settle.party_id,
        [isRec ? "invoice_id" : "purchase_id"]: settle.id,
        amount: value,
        payment_date: toISODate(new Date()),
        method: "cash",
        reference: settle.no,
        notes: note || null,
      };
      const { error } = await api.rpc(isRec ? "receive_customer_payment" : "pay_supplier", { payload });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(isRec ? "Payment received" : "Payment made");
      setSettle(null);
      setAmount("");
      setNote("");
      void qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can(isRec ? "invoices" : "purchases", "view")) return <NoAccess module="Dues & Payments" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dues & Payments"
        subtitle="Outstanding invoices and purchase bills — settle them in cash to close the balance"
        icon={HandCoins}
        actions={
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(isRec ? "receivables" : "payables", rows, [
                { key: "no", label: isRec ? "Invoice" : "Bill", value: (d) => d.no },
                { key: "party", label: isRec ? "Customer" : "Supplier", value: (d) => partyName(d.party_id) },
                { key: "date", label: "Date", value: (d) => d.date },
                { key: "total", label: "Total", value: (d) => d.total },
                { key: "paid", label: "Paid", value: (d) => d.paid },
                { key: "due", label: "Balance", value: (d) => d.due },
                { key: "status", label: "Status", value: (d) => d.payment_status },
              ])

            }
          >
            <Download className="mr-2 size-4" /> CSV
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={isRec ? "Total receivable" : "Total payable"} value={money(totalDue)} icon={CircleDollarSign} tone="brand" loading={loading} />
        <StatCard label="Open documents" value={rows.length} icon={Wallet} tone="info" loading={loading} />
        <StatCard label="Partially paid" value={partial} icon={AlertTriangle} tone="warning" loading={loading} />
      </div>

      <SectionCard
        title={isRec ? "Customer receivables" : "Supplier payables"}
        bodyClassName="p-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              value={mode}
              onValueChange={(v) => {
                setMode(v as "receivable" | "payable");
                setParty("all");
              }}
            >
              <TabsList>
                <TabsTrigger value="receivable">Receivables</TabsTrigger>
                <TabsTrigger value="payable">Payables</TabsTrigger>
              </TabsList>
            </Tabs>
            <SearchInput value={search} onChange={setSearch} placeholder="Search document or party…" className="sm:w-60" />
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All status</SelectItem>
                <SelectItem value="due">Unpaid</SelectItem>
                <SelectItem value="partial">Partially paid</SelectItem>
              </SelectContent>
            </Select>
            <Select value={party} onValueChange={setParty}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRec ? "All customers" : "All suppliers"}</SelectItem>
                {parties.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      >
        {loading ? (
          <div className="p-4">
            <TableSkeleton cols={7} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title="Nothing outstanding" description="Every document in this view is fully paid." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{isRec ? "Invoice" : "Bill"}</TableHead>
                  <TableHead>{isRec ? "Customer" : "Supplier"}</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((d) => (
                  <TableRow key={d.id} className="transition-colors hover:bg-secondary/50">
                    <TableCell className="font-medium">{d.no}</TableCell>
                    <TableCell>{partyName(d.party_id)}</TableCell>
                    <TableCell>{formatDate(d.date)}</TableCell>
                    <TableCell className="num text-right">{money(d.total)}</TableCell>
                    <TableCell className="num text-right">{money(d.paid)}</TableCell>
                    <TableCell className="num text-right font-semibold text-destructive">{money(d.due)}</TableCell>
                    <TableCell>
                      <StatusPill status={d.payment_status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        disabled={!can(isRec ? "invoices" : "purchases", "payment") || !d.party_id}
                        onClick={() => {
                          setSettle(d);
                          setAmount(String(d.due));
                          setNote("");
                        }}
                      >
                        {isRec ? "Receive" : "Pay"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>

      <Dialog open={!!settle} onOpenChange={(o) => !o && setSettle(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isRec ? "Receive payment" : "Pay supplier"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-xl bg-secondary/60 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{settle?.no}</span>
                <span>{partyName(settle?.party_id ?? null)}</span>
              </div>
              <div className="mt-1 flex justify-between font-semibold">
                <span>Balance due</span>
                <span className="num text-primary">{money(settle?.due ?? 0)}</span>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Amount (cash)</Label>
              <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Note</Label>
              <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSettle(null)}>
              Cancel
            </Button>
            <Button onClick={() => pay.mutate()} disabled={pay.isPending}>
              {isRec ? "Receive payment" : "Record payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
