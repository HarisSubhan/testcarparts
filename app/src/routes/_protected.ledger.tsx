import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader, SectionCard, TableSkeleton, EmptyState, NoAccess, StatCard } from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, BookOpen } from "lucide-react";
import { downloadCsv } from "@/lib/export";
import { money, num, formatDate } from "@/lib/format";

export const Route = createFileRoute("/_protected/ledger")({
  head: () => ({
    meta: [
      { title: "Ledger — AutoParts POS" },
      { name: "description", content: "Customer and supplier ledgers with running balances for every account." },
      { property: "og:title", content: "Ledger — AutoParts POS" },
      { property: "og:description", content: "Customer and supplier ledgers with running balances." },
    ],
  }),
  component: LedgerPage,
});

interface Entry {
  id: string;
  entry_date: string;
  ref_type: string;
  reference: string | null;
  description: string | null;
  debit: number;
  credit: number;
}

function LedgerPage() {
  const { can } = useAuth();
  const [mode, setMode] = useState<"customer" | "supplier">("customer");
  const [partyId, setPartyId] = useState("");

  const customers = useQuery({
    queryKey: ["customers"],
    queryFn: async () => (await api.from("customers").select("id,name,code").order("name")).data ?? [],
  });
  const suppliers = useQuery({
    queryKey: ["suppliers"],
    queryFn: async () => (await api.from("suppliers").select("id,name,code").order("name")).data ?? [],
  });

  const parties = mode === "customer" ? (customers.data ?? []) : (suppliers.data ?? []);

  const entries = useQuery({
    queryKey: ["ledger", mode, partyId],
    enabled: !!partyId,
    queryFn: async () => {
      const table = mode === "customer" ? "customer_ledger" : "supplier_ledger";
      const column = mode === "customer" ? "customer_id" : "supplier_id";
      const query = api.from(table).select("*").order("entry_date").order("created_at");
      const { data, error } = await (query as unknown as {
        eq: (col: string, val: string) => Promise<{ data: unknown; error: Error | null }>;
      }).eq(column, partyId);
      if (error) throw error;
      return data as unknown as Entry[];
    },
  });

  const rows = useMemo(() => {
    let balance = 0;
    return (entries.data ?? []).map((e) => {
      balance += num(e.debit) - num(e.credit);
      return { ...e, balance };
    });
  }, [entries.data]);

  const totalDebit = rows.reduce((s, r) => s + num(r.debit), 0);
  const totalCredit = rows.reduce((s, r) => s + num(r.credit), 0);
  const closing = totalDebit - totalCredit;

  if (!can("ledger", "view")) return <NoAccess module="Ledger" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ledger"
        subtitle="Account statements with running balances"
        icon={BookOpen}
        actions={
          can("ledger", "export") && rows.length > 0 ? (
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(`${mode}-ledger`, rows, [
                  { key: "date", label: "Date", value: (r) => r.entry_date },
                  { key: "ref", label: "Reference", value: (r) => r.reference ?? "" },
                  { key: "desc", label: "Description", value: (r) => r.description ?? "" },
                  { key: "debit", label: "Debit", value: (r) => r.debit },
                  { key: "credit", label: "Credit", value: (r) => r.credit },
                  { key: "balance", label: "Balance", value: (r) => r.balance },
                ])
              }
            >
              <Download className="mr-2 size-4" /> Export
            </Button>
          ) : null
        }
      />

      <SectionCard bodyClassName="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Tabs
            value={mode}
            onValueChange={(v) => {
              setMode(v as "customer" | "supplier");
              setPartyId("");
            }}
          >
            <TabsList>
              <TabsTrigger value="customer">Customers</TabsTrigger>
              <TabsTrigger value="supplier">Suppliers</TabsTrigger>
            </TabsList>
          </Tabs>
          <Select value={partyId} onValueChange={setPartyId}>
            <SelectTrigger className="sm:w-80">
              <SelectValue placeholder={`Select ${mode}`} />
            </SelectTrigger>
            <SelectContent>
              {parties.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </SectionCard>

      {partyId ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Total debit" value={money(totalDebit)} tone="info" loading={entries.isLoading} />
            <StatCard label="Total credit" value={money(totalCredit)} tone="success" loading={entries.isLoading} />
            <StatCard
              label={closing >= 0 ? (mode === "customer" ? "Receivable" : "Advance paid") : mode === "customer" ? "Advance" : "Payable"}
              value={money(Math.abs(closing))}
              tone={closing > 0 ? "warning" : "default"}
              loading={entries.isLoading}
            />
          </div>

          <SectionCard title="Statement" bodyClassName="p-0">
            {entries.isLoading ? (
              <TableSkeleton rows={6} cols={5} />
            ) : rows.length === 0 ? (
              <EmptyState title="No ledger entries" description="Transactions for this account will appear here." />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Debit</TableHead>
                      <TableHead className="text-right">Credit</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="text-sm">{formatDate(r.entry_date)}</TableCell>
                        <TableCell className="text-sm">
                          {r.description ?? r.ref_type}
                          {r.reference ? <div className="num text-xs text-muted-foreground">{r.reference}</div> : null}
                        </TableCell>
                        <TableCell className="num text-right">{num(r.debit) ? money(r.debit) : "—"}</TableCell>
                        <TableCell className="num text-right">{num(r.credit) ? money(r.credit) : "—"}</TableCell>
                        <TableCell className="num text-right font-medium">{money(r.balance)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </>
      ) : (
        <EmptyState title="Select an account" description="Choose a customer or supplier to view their statement." />
      )}
    </div>
  );
}
