import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader, SearchInput, SectionCard, TableSkeleton, EmptyState, ConfirmDialog, NoAccess } from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, Download } from "lucide-react";
import { downloadCsv } from "@/lib/export";
import { formatDate } from "@/lib/format";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";


type Row = { id: string; name: string; description?: string | null; is_active: boolean; created_at: string };

export function SimpleCrudPage({
  table,
  module,
  title,
  subtitle,
  withDescription = true,
}: {
  table: "brands" | "categories" | "expense_categories";
  module: string;
  title: string;
  subtitle: string;
  withDescription?: boolean;
}) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [active, setActive] = useState(true);
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: [table],
    queryFn: async () => {
      const { data, error } = await api.from(table).select("*").order("name");
      if (error) throw error;
      return data as unknown as Row[];
    },
  });

  const rows = useMemo(
    () => (data ?? []).filter((r) => r.name.toLowerCase().includes(search.toLowerCase())),
    [data, search],
  );

  const selection = useSelection(rows);

  const csvColumns = [
    { key: "name", label: "Name", value: (r: Row) => r.name },
    { key: "description", label: "Description", value: (r: Row) => r.description ?? "" },
    { key: "active", label: "Active", value: (r: Row) => (r.is_active ? "yes" : "no") },
    { key: "created", label: "Created", value: (r: Row) => r.created_at },
  ];

  const save = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = { name: name.trim(), is_active: active };
      if (withDescription) payload["description"] = description.trim() || null;
      if (editing) {
        const { error } = await api.from(table).update(payload as never).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await api.from(table).insert(payload as never);
        if (error) throw error;
      }
      await api.rpc("log_audit", {
        _action: editing ? "update" : "create",
        _module: module,
        _reference: name.trim(),
      });
    },
    onSuccess: () => {
      toast.success(editing ? "Updated" : "Created");
      setOpen(false);
      void qc.invalidateQueries({ queryKey: [table] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await api.from(table).delete().in("id", ids);
      if (error) throw error;
      await api.rpc("log_audit", { _action: "delete", _module: module, _reference: `${ids.length} record(s)` });
    },
    onSuccess: () => {
      toast.success("Deleted");
      selection.clear();
      void qc.invalidateQueries({ queryKey: [table] });
    },
    onError: (e: Error) => toast.error(e.message),
  });


  if (!can(module, "view")) return <NoAccess module={title} />;

  function openNew() {
    setEditing(null);
    setName("");
    setDescription("");
    setActive(true);
    setOpen(true);
  }

  function openEdit(row: Row) {
    setEditing(row);
    setName(row.name);
    setDescription(row.description ?? "");
    setActive(row.is_active);
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <>
            {can(module, "export") ? (
              <Button
                variant="outline"
                onClick={() =>
                  downloadCsv(table, rows, [
                    { key: "name", label: "Name", value: (r) => r.name },
                    { key: "description", label: "Description", value: (r) => r.description ?? "" },
                    { key: "active", label: "Active", value: (r) => (r.is_active ? "yes" : "no") },
                  ])
                }
              >
                <Download className="mr-2 size-4" /> Export
              </Button>
            ) : null}
            {can(module, "create") ? (
              <Button onClick={openNew}>
                <Plus className="mr-2 size-4" /> Add {title.replace(/s$/, "")}
              </Button>
            ) : null}
          </>
        }
      />

      <SectionCard
        title={`${rows.length} record${rows.length === 1 ? "" : "s"}`}
        actions={<SearchInput value={search} onChange={setSearch} placeholder={`Search ${title.toLowerCase()}…`} />}
        bodyClassName="p-0"
      >
        {isLoading ? (
          <TableSkeleton rows={5} cols={4} />
        ) : rows.length === 0 ? (
          <EmptyState title={`No ${title.toLowerCase()} yet`} description="Create your first record to get started." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="w-10 px-5 py-3">
                    <SelectAllBox selection={selection} rows={rows} />
                  </th>
                  <th className="px-5 py-3 font-medium">Name</th>
                  {withDescription ? <th className="px-5 py-3 font-medium">Description</th> : null}
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border/60 transition-colors hover:bg-accent/40">
                    <td className="px-5 py-3">
                      <RowBox selection={selection} id={r.id} />
                    </td>
                    <td className="px-5 py-3 font-medium">{r.name}</td>
                    {withDescription ? (
                      <td className="px-5 py-3 text-muted-foreground">{r.description || "—"}</td>
                    ) : null}
                    <td className="px-5 py-3">
                      <Badge variant={r.is_active ? "default" : "secondary"}>
                        {r.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{formatDate(r.created_at)}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        {can(module, "edit") ? (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(r)}>
                            <Pencil className="size-4" />
                          </Button>
                        ) : null}
                        {can(module, "delete") ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            onClick={() => setDeleteIds([r.id])}
                          >

                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${title}` : `New ${title}`}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="crud-name">Name</Label>
              <Input id="crud-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            {withDescription ? (
              <div className="space-y-2">
                <Label htmlFor="crud-desc">Description</Label>
                <Textarea id="crud-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            ) : null}
            <div className="flex items-center justify-between rounded-xl border border-border px-4 py-3">
              <div>
                <p className="text-sm font-medium">Active</p>
                <p className="text-xs text-muted-foreground">Inactive records are hidden from pickers.</p>
              </div>
              <Switch checked={active} onCheckedChange={setActive} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>
              Save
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
            hidden: !can(module, "export"),
            onClick: () => downloadCsv(table, selection.selectedRows, csvColumns),
          },
          {
            label: "Download",
            icon: <Download className="size-4" />,
            hidden: !can(module, "export"),
            onClick: () => downloadCsv(`${table}-selected`, selection.selectedRows, csvColumns),
          },
          {
            label: "Delete",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !can(module, "delete"),
            onClick: () => setDeleteIds(selection.ids),
          },
        ]}
      />

      <ConfirmDialog
        open={!!deleteIds}
        onOpenChange={(o) => !o && setDeleteIds(null)}
        title={`Delete ${deleteIds?.length ?? 0} record(s)?`}
        description="This cannot be undone. Records linked to products or expenses cannot be deleted."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteIds) remove.mutate(deleteIds);
          setDeleteIds(null);
        }}
      />

    </div>
  );
}
