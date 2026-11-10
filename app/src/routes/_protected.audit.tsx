import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader, SectionCard, TableSkeleton, EmptyState, NoAccess, SearchInput, Pager, StatCard } from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, History } from "lucide-react";
import { downloadCsv } from "@/lib/export";
import { formatDateTime } from "@/lib/format";
import { MODULES } from "@/lib/nav";

export const Route = createFileRoute("/_protected/audit")({
  head: () => ({
    meta: [
      { title: "Audit Log — AutoParts POS" },
      { name: "description", content: "Full activity trail of every create, edit, cancel and payment action in the system." },
      { property: "og:title", content: "Audit Log — AutoParts POS" },
      { property: "og:description", content: "Full activity trail of every action in the system." },
    ],
  }),
  component: AuditPage,
});

interface Log {
  id: string;
  username: string | null;
  action: string;
  module: string;
  reference: string | null;
  description: string | null;
  created_at: string;
}

const PAGE_SIZE = 20;

const TONE: Record<string, string> = {
  create: "bg-success/12 text-success",
  update: "bg-info/12 text-info",
  edit: "bg-info/12 text-info",
  delete: "bg-destructive/12 text-destructive",
  cancel: "bg-destructive/12 text-destructive",
  payment: "bg-primary/12 text-primary",
  split: "bg-warning/12 text-warning",
};

function AuditPage() {
  const { can } = useAuth();
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [page, setPage] = useState(1);

  const logs = useQuery({
    queryKey: ["audit_logs"],
    queryFn: async () => {
      const { data, error } = await api
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data as unknown as Log[];
    },
  });

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return (logs.data ?? []).filter((l) => {
      if (moduleFilter !== "all" && l.module !== moduleFilter) return false;
      return (
        !q ||
        (l.username ?? "").toLowerCase().includes(q) ||
        (l.reference ?? "").toLowerCase().includes(q) ||
        (l.description ?? "").toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q)
      );
    });
  }, [logs.data, search, moduleFilter]);

  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const today = new Date().toDateString();
  const todayCount = (logs.data ?? []).filter((l) => new Date(l.created_at).toDateString() === today).length;
  const users = new Set((logs.data ?? []).map((l) => l.username).filter(Boolean)).size;

  if (!can("audit", "view")) return <NoAccess module="Audit Log" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Log"
        subtitle="Every action taken in the system, with who and when"
        icon={History}
        actions={
          can("audit", "export") ? (
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv("audit-log", rows, [
                  { key: "time", label: "Time", value: (r) => r.created_at },
                  { key: "user", label: "User", value: (r) => r.username ?? "" },
                  { key: "action", label: "Action", value: (r) => r.action },
                  { key: "module", label: "Module", value: (r) => r.module },
                  { key: "ref", label: "Reference", value: (r) => r.reference ?? "" },
                  { key: "desc", label: "Description", value: (r) => r.description ?? "" },
                ])
              }
            >
              <Download className="mr-2 size-4" /> Export
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Recorded events" value={String((logs.data ?? []).length)} tone="brand" loading={logs.isLoading} />
        <StatCard label="Today" value={String(todayCount)} tone="info" />
        <StatCard label="Active users" value={String(users)} tone="success" />
      </div>

      <SectionCard
        title="Activity"
        bodyClassName="p-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={moduleFilter}
              onValueChange={(v) => {
                setModuleFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All modules</SelectItem>
                {MODULES.map((m) => (
                  <SelectItem key={m.key} value={m.key}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <SearchInput value={search} onChange={setSearch} placeholder="Search user, reference…" />
          </div>
        }
      >
        {logs.isLoading ? (
          <TableSkeleton rows={8} cols={5} />
        ) : rows.length === 0 ? (
          <EmptyState title="No activity yet" description="Actions performed in the app will be logged here." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{formatDateTime(l.created_at)}</TableCell>
                    <TableCell className="text-sm font-medium">{l.username ?? "system"}</TableCell>
                    <TableCell>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${TONE[l.action] ?? "bg-muted text-muted-foreground"}`}>
                        {l.action}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="capitalize">
                        {l.module}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {l.description ?? "—"}
                      {l.reference ? <div className="num text-xs text-muted-foreground">{l.reference}</div> : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} />
          </div>
        )}
      </SectionCard>
    </div>
  );
}
