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
  ConfirmDialog,
} from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { ShieldCheck, SlidersHorizontal, Users as UsersIcon, UserPlus, KeyRound, Trash2, Pencil, Download, Plus } from "lucide-react";
import { MODULES } from "@/lib/nav";
import { initials, formatDate } from "@/lib/format";
import { downloadCsv } from "@/lib/export";
import { adminCreateUser, adminDeleteUser, adminSetPassword } from "@/lib/admin-users.functions";
import { useSelection, SelectAllBox, RowBox, BulkBar } from "@/components/app/bulk";

export const Route = createFileRoute("/_protected/users")({
  head: () => ({
    meta: [
      { title: "Users & Roles — AutoParts POS" },
      { name: "description", content: "Create staff accounts, build custom roles and control per-module permissions." },
      { property: "og:title", content: "Users & Roles — AutoParts POS" },
      { property: "og:description", content: "Staff accounts, custom roles and granular permissions." },
    ],
  }),
  component: UsersPage,
});

interface Profile {
  id: string;
  username: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  created_at: string;
}

interface RoleMeta {
  role: string;
  label: string;
  description: string | null;
  is_system: boolean;
  is_active: boolean;
}

const EMPTY_FORM = {
  email: "",
  password: "",
  username: "",
  full_name: "",
  phone: "",
  role: "cashier",
  status: "active" as "active" | "inactive",
};

function UsersPage() {
  const { can, user, isSuperAdmin } = useAuth();
  const qc = useQueryClient();
  const createUserFn = adminCreateUser;
  const setPasswordFn = adminSetPassword;
  const deleteUserFn = adminDeleteUser;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [permUser, setPermUser] = useState<Profile | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editUser, setEditUser] = useState<Profile | null>(null);
  const [editForm, setEditForm] = useState({ username: "", full_name: "", phone: "", status: "active" });
  const [pwUser, setPwUser] = useState<Profile | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [deleteTargets, setDeleteTargets] = useState<string[] | null>(null);

  const [roleDialog, setRoleDialog] = useState(false);
  const [roleForm, setRoleForm] = useState({ key: "", label: "", description: "" });
  const [permRoleKey, setPermRoleKey] = useState<string | null>(null);
  const [draftPerms, setDraftPerms] = useState<Set<string>>(new Set());
  const [deleteRoleKeys, setDeleteRoleKeys] = useState<string[] | null>(null);

  const profiles = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => {
      const { data, error } = await api.from("profiles").select("*").order("created_at");
      if (error) throw error;
      return data as unknown as Profile[];
    },
  });
  const roles = useQuery({
    queryKey: ["user_roles"],
    queryFn: async () => {
      const { data, error } = await api.from("user_roles").select("user_id,role");
      if (error) throw error;
      return data ?? [];
    },
  });
  const roleMeta = useQuery({
    queryKey: ["role_meta"],
    queryFn: async () => {
      const { data, error } = await api.from("role_meta").select("*").order("is_system", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as RoleMeta[];
    },
  });
  const overrides = useQuery({
    queryKey: ["user_permissions", permUser?.id],
    enabled: !!permUser,
    queryFn: async () => {
      const { data, error } = await api
        .from("user_permissions")
        .select("module,action,allowed")
        .eq("user_id", permUser!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const rolePerms = useQuery({
    queryKey: ["role_permissions"],
    queryFn: async () => (await api.from("role_permissions").select("role,module,action")).data ?? [],
  });

  const roleOf = (id: string) => (roles.data ?? []).find((r) => r.user_id === id)?.role as string | undefined;
  const roleLabel = (key?: string) => (roleMeta.data ?? []).find((r) => r.role === key)?.label ?? (key ?? "none").replace(/_/g, " ");

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return (profiles.data ?? []).filter((p) => {
      const matches =
        !q ||
        p.username.toLowerCase().includes(q) ||
        (p.full_name ?? "").toLowerCase().includes(q) ||
        (p.email ?? "").toLowerCase().includes(q) ||
        (p.phone ?? "").toLowerCase().includes(q);
      const st = statusFilter === "all" || p.status === statusFilter;
      const rl = roleFilter === "all" || roleOf(p.id) === roleFilter;
      return matches && st && rl;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles.data, roles.data, search, statusFilter, roleFilter]);

  const selection = useSelection(rows);
  const customRoleRows = useMemo(
    () => (roleMeta.data ?? []).filter((r) => !r.is_system),
    [roleMeta.data],
  );
  const roleSelection = useSelection(
    useMemo(() => customRoleRows.map((r) => ({ id: r.role, ...r })), [customRoleRows]),
  );

  const setRole = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: string }) => {
      await api.from("user_roles").delete().eq("user_id", id);
      const { error } = await api.from("user_roles").insert({ user_id: id, role: role as never });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Role updated");
      void qc.invalidateQueries({ queryKey: ["user_roles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "active" | "inactive" }) => {
      const { error } = await api.from("profiles").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(v.status === "active" ? "User activated" : "User deactivated");
      void qc.invalidateQueries({ queryKey: ["profiles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createUser = useMutation({
    mutationFn: async () => createUserFn({ data: form }),
    onSuccess: () => {
      toast.success("User created");
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      void qc.invalidateQueries({ queryKey: ["profiles"] });
      void qc.invalidateQueries({ queryKey: ["user_roles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveUser = useMutation({
    mutationFn: async () => {
      if (!editUser) return;
      const { error } = await api
        .from("profiles")
        .update({
          username: editForm.username.trim(),
          full_name: editForm.full_name.trim() || null,
          phone: editForm.phone.trim() || null,
          status: editForm.status as "active" | "inactive",
        })
        .eq("id", editUser.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("User updated");
      setEditUser(null);
      void qc.invalidateQueries({ queryKey: ["profiles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const changePassword = useMutation({
    mutationFn: async () => setPasswordFn({ data: { userId: pwUser!.id, password: newPassword } }),
    onSuccess: () => {
      toast.success("Password changed");
      setPwUser(null);
      setNewPassword("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeUser = useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) {
        await deleteUserFn({ data: { userId: id } });
      }
    },
    onSuccess: () => {
      toast.success("User(s) deleted");
      setDeleteTargets(null);
      selection.clear();
      void qc.invalidateQueries({ queryKey: ["profiles"] });
      void qc.invalidateQueries({ queryKey: ["user_roles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const togglePerm = useMutation({
    mutationFn: async ({ module, action, allowed }: { module: string; action: string; allowed: boolean | null }) => {
      if (!permUser) return;
      if (allowed === null) {
        const { error } = await api
          .from("user_permissions")
          .delete()
          .eq("user_id", permUser.id)
          .eq("module", module)
          .eq("action", action);
        if (error) throw error;
        return;
      }
      const { error } = await api
        .from("user_permissions")
        .upsert({ user_id: permUser.id, module, action, allowed }, { onConflict: "user_id,module,action" });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["user_permissions", permUser?.id] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const createRole = useMutation({
    mutationFn: async () => {
      const { error } = await api.rpc("create_custom_role", {
        _key: roleForm.key.trim() || roleForm.label.trim(),
        _label: roleForm.label.trim(),
        _description: roleForm.description.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Role created");
      setRoleDialog(false);
      setRoleForm({ key: "", label: "", description: "" });
      void qc.invalidateQueries({ queryKey: ["role_meta"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveRolePerms = useMutation({
    mutationFn: async () => {
      const perms = [...draftPerms].map((k) => {
        const [module, action] = k.split(".");
        return { module, action };
      });
      const { error } = await api.rpc("set_role_permissions", { _role: permRoleKey!, _perms: perms });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Role permissions saved");
      setPermRoleKey(null);
      void qc.invalidateQueries({ queryKey: ["role_permissions"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeRole = useMutation({
    mutationFn: async (keys: string[]) => {
      for (const key of keys) {
        const { error } = await api.rpc("delete_custom_role", { _role: key });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Role(s) deleted");
      setDeleteRoleKeys(null);
      roleSelection.clear();
      void qc.invalidateQueries({ queryKey: ["role_meta"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can("users", "view")) return <NoAccess module="Users" />;

  const permRole = permUser ? roleOf(permUser.id) : undefined;
  const roleHas = (role: string | undefined, module: string, action: string) =>
    !!role &&
    (role === "super_admin" ||
      (rolePerms.data ?? []).some((r) => r.role === role && r.module === module && r.action === action));
  const overrideOf = (module: string, action: string) =>
    (overrides.data ?? []).find((o) => o.module === module && o.action === action)?.allowed ?? null;

  const active = (profiles.data ?? []).filter((p) => p.status === "active").length;

  const userCsvColumns = [
    { key: "username", label: "Username", value: (r: Profile) => r.username },
    { key: "full_name", label: "Full name", value: (r: Profile) => r.full_name ?? "" },
    { key: "email", label: "Email", value: (r: Profile) => r.email ?? "" },
    { key: "phone", label: "Phone", value: (r: Profile) => r.phone ?? "" },
    { key: "role", label: "Role", value: (r: Profile) => roleLabel(roleOf(r.id)) },
    { key: "status", label: "Status", value: (r: Profile) => r.status },
    { key: "created_at", label: "Joined", value: (r: Profile) => formatDate(r.created_at) },
  ];

  function openRolePerms(role: RoleMeta) {
    const set = new Set<string>();
    (rolePerms.data ?? [])
      .filter((r) => r.role === role.role)
      .forEach((r) => set.add(`${r.module}.${r.action}`));
    setDraftPerms(set);
    setPermRoleKey(role.role);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Roles"
        subtitle="Staff accounts, custom roles and granular permissions"
        icon={ShieldCheck}
        actions={
          can("users", "create") ? (
            <Button onClick={() => setCreateOpen(true)}>
              <UserPlus className="mr-2 size-4" /> New user
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Total users" value={String((profiles.data ?? []).length)} icon={UsersIcon} tone="brand" loading={profiles.isLoading} />
        <StatCard label="Active" value={String(active)} tone="success" />
        <StatCard label="Inactive" value={String((profiles.data ?? []).length - active)} tone="warning" />
        <StatCard label="Roles" value={String((roleMeta.data ?? []).length)} tone="default" />
      </div>

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="roles">Roles</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-4">
          <SectionCard
            title="Team"
            bodyClassName="p-0"
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <SearchInput value={search} onChange={setSearch} placeholder="Search users…" />
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All roles</SelectItem>
                    {(roleMeta.data ?? []).map((r) => (
                      <SelectItem key={r.role} value={r.role}>{r.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    downloadCsv("users", rows, [
                      { key: "username", label: "Username", value: (r) => r.username },
                      { key: "full_name", label: "Full name", value: (r) => r.full_name ?? "" },
                      { key: "email", label: "Email", value: (r) => r.email ?? "" },
                      { key: "phone", label: "Phone", value: (r) => r.phone ?? "" },
                      { key: "role", label: "Role", value: (r) => roleLabel(roleOf(r.id)) },
                      { key: "status", label: "Status", value: (r) => r.status },
                      { key: "created_at", label: "Joined", value: (r) => formatDate(r.created_at) },
                    ])
                  }
                >
                  <Download className="mr-2 size-4" /> CSV
                </Button>
              </div>
            }
          >
            {profiles.isLoading ? (
              <TableSkeleton rows={5} cols={5} />
            ) : rows.length === 0 ? (
              <EmptyState title="No users" description="Create a staff account to get started." />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <SelectAllBox selection={selection} rows={rows} />
                      </TableHead>
                      <TableHead>User</TableHead>
                      <TableHead>Contact</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Active</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((p) => (
                      <TableRow key={p.id} className="transition-colors hover:bg-muted/50" data-state={selection.has(p.id) ? "selected" : undefined}>
                        <TableCell>
                          <RowBox selection={selection} id={p.id} />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="grid size-9 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                              {initials(p.full_name || p.username)}
                            </div>
                            <div>
                              <p className="text-sm font-medium">{p.full_name || p.username}</p>
                              <p className="text-xs text-muted-foreground">
                                @{p.username} · joined {formatDate(p.created_at)}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {p.email ?? "—"}
                          {p.phone ? <div className="num text-xs">{p.phone}</div> : null}
                        </TableCell>
                        <TableCell>
                          {can("users", "edit") && p.id !== user?.id ? (
                            <Select value={roleOf(p.id) ?? ""} onValueChange={(v) => setRole.mutate({ id: p.id, role: v })}>
                              <SelectTrigger className="w-40">
                                <SelectValue placeholder="No role" />
                              </SelectTrigger>
                              <SelectContent>
                                {(roleMeta.data ?? [])
                                  .filter((r) => r.is_active)
                                  .map((r) => (
                                    <SelectItem key={r.role} value={r.role}>
                                      {r.label}
                                    </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge variant="secondary">{roleLabel(roleOf(p.id))}</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={p.status === "active"}
                            disabled={!can("users", "edit") || p.id === user?.id}
                            onCheckedChange={(v) => setStatus.mutate({ id: p.id, status: v ? "active" : "inactive" })}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Edit"
                              disabled={!can("users", "edit")}
                              onClick={() => {
                                setEditUser(p);
                                setEditForm({
                                  username: p.username,
                                  full_name: p.full_name ?? "",
                                  phone: p.phone ?? "",
                                  status: p.status,
                                });
                              }}
                            >
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Change password"
                              disabled={!can("users", "edit")}
                              onClick={() => setPwUser(p)}
                            >
                              <KeyRound className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Permissions"
                              disabled={!can("users", "permissions")}
                              onClick={() => setPermUser(p)}
                            >
                              <SlidersHorizontal className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Delete"
                              disabled={!can("users", "delete") || p.id === user?.id}
                              onClick={() => setDeleteTargets([p.id])}
                            >
                              <Trash2 className="size-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="roles" className="mt-4">
          <SectionCard
            title="Roles"
            bodyClassName="p-0"
            actions={
              isSuperAdmin ? (
                <Button size="sm" onClick={() => setRoleDialog(true)}>
                  <Plus className="mr-2 size-4" /> New role
                </Button>
              ) : null
            }
          >
            {roleMeta.isLoading ? (
              <TableSkeleton rows={4} cols={4} />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <SelectAllBox selection={roleSelection} rows={customRoleRows.map((r) => ({ id: r.role, ...r }))} />
                      </TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Users</TableHead>
                      <TableHead>Permissions</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(roleMeta.data ?? []).map((r) => {
                      const userCount = (roles.data ?? []).filter((x) => x.role === r.role).length;
                      const permCount =
                        r.role === "super_admin"
                          ? "All"
                          : String((rolePerms.data ?? []).filter((x) => x.role === r.role).length);
                      return (
                        <TableRow key={r.role} className="transition-colors hover:bg-muted/50" data-state={roleSelection.has(r.role) ? "selected" : undefined}>
                          <TableCell>
                            {r.is_system ? null : <RowBox selection={roleSelection} id={r.role} />}
                          </TableCell>
                          <TableCell>
                            <p className="text-sm font-medium">{r.label}</p>
                            <p className="text-xs text-muted-foreground">{r.role}</p>
                          </TableCell>
                          <TableCell className="max-w-sm text-sm text-muted-foreground">{r.description ?? "—"}</TableCell>
                          <TableCell className="num text-sm">{userCount}</TableCell>
                          <TableCell className="num text-sm">{permCount}</TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={!isSuperAdmin || r.role === "super_admin"}
                                onClick={() => openRolePerms(r)}
                              >
                                <SlidersHorizontal className="mr-2 size-4" /> Permissions
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Delete role"
                                disabled={!isSuperAdmin || r.is_system}
                                onClick={() => setDeleteRoleKeys([r.role])}
                              >
                                <Trash2 className="size-4 text-destructive" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* Create user */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New staff account</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Full name</Label>
              <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Username</Label>
              <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Password</Label>
              <Input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(roleMeta.data ?? [])
                    .filter((r) => r.is_active)
                    .map((r) => (
                      <SelectItem key={r.role} value={r.role}>{r.label}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as "active" | "inactive" })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={createUser.isPending} onClick={() => createUser.mutate()}>Create user</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit user */}
      <Dialog open={!!editUser} onOpenChange={(o) => !o && setEditUser(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit {editUser?.username}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Username</Label>
              <Input value={editForm.username} onChange={(e) => setEditForm({ ...editForm, username: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Full name</Label>
              <Input value={editForm.full_name} onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={editForm.status} onValueChange={(v) => setEditForm({ ...editForm, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditUser(null)}>Cancel</Button>
            <Button disabled={saveUser.isPending} onClick={() => saveUser.mutate()}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change password */}
      <Dialog open={!!pwUser} onOpenChange={(o) => !o && setPwUser(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Change password — {pwUser?.username}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>New password</Label>
            <Input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="min. 6 characters" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPwUser(null)}>Cancel</Button>
            <Button disabled={changePassword.isPending} onClick={() => changePassword.mutate()}>Update</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create role */}
      <Dialog open={roleDialog} onOpenChange={setRoleDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New role</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Role name</Label>
              <Input
                value={roleForm.label}
                placeholder="Sales Manager"
                onChange={(e) => setRoleForm({ ...roleForm, label: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Key (optional)</Label>
              <Input
                value={roleForm.key}
                placeholder="sales_manager"
                onChange={(e) => setRoleForm({ ...roleForm, key: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={roleForm.description}
                onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
              />
            </div>
            <p className="text-xs text-muted-foreground">Create the role, then assign its module permissions.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRoleDialog(false)}>Cancel</Button>
            <Button disabled={createRole.isPending || !roleForm.label.trim()} onClick={() => createRole.mutate()}>
              Create role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Role permissions */}
      <Dialog open={!!permRoleKey} onOpenChange={(o) => !o && setPermRoleKey(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Permissions — {roleLabel(permRoleKey ?? undefined)}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {MODULES.map((m) => (
              <div key={m.key} className="rounded-xl border p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-semibold">{m.label}</p>
                  <button
                    type="button"
                    className="text-[10px] uppercase text-muted-foreground underline"
                    onClick={() => {
                      const next = new Set(draftPerms);
                      const all = m.actions.every((a) => next.has(`${m.key}.${a}`));
                      m.actions.forEach((a) => (all ? next.delete(`${m.key}.${a}`) : next.add(`${m.key}.${a}`)));
                      setDraftPerms(next);
                    }}
                  >
                    toggle all
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {m.actions.map((a) => {
                    const key = `${m.key}.${a}`;
                    return (
                      <div key={a} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2">
                        <Label className="text-xs capitalize">{a}</Label>
                        <Switch
                          checked={draftPerms.has(key)}
                          onCheckedChange={(v) => {
                            const next = new Set(draftPerms);
                            if (v) next.add(key);
                            else next.delete(key);
                            setDraftPerms(next);
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPermRoleKey(null)}>Cancel</Button>
            <Button disabled={saveRolePerms.isPending} onClick={() => saveRolePerms.mutate()}>Save permissions</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* User permission overrides */}
      <Dialog open={!!permUser} onOpenChange={(o) => !o && setPermUser(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Overrides — {permUser?.full_name || permUser?.username}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Toggles override the role defaults. Reset an override to fall back to the{" "}
            <span className="font-medium">{roleLabel(permRole)}</span> role.
          </p>
          <div className="space-y-4">
            {MODULES.map((m) => (
              <div key={m.key} className="rounded-xl border p-4">
                <p className="mb-3 text-sm font-semibold">{m.label}</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {m.actions.map((a) => {
                    const ov = overrideOf(m.key, a);
                    const effective = ov === null ? roleHas(permRole, m.key, a) : ov;
                    return (
                      <div key={a} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2">
                        <Label className="text-xs capitalize">{a}</Label>
                        <div className="flex items-center gap-2">
                          {ov !== null ? (
                            <button
                              type="button"
                              className="text-[10px] uppercase text-muted-foreground underline"
                              onClick={() => togglePerm.mutate({ module: m.key, action: a, allowed: null })}
                            >
                              reset
                            </button>
                          ) : null}
                          <Switch
                            checked={effective}
                            onCheckedChange={(v) => togglePerm.mutate({ module: m.key, action: a, allowed: v })}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button onClick={() => setPermUser(null)}>Done</Button>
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
            hidden: !can("users", "export"),
            onClick: () => downloadCsv("users", selection.selectedRows, userCsvColumns),
          },
          {
            label: "Download",
            icon: <Download className="size-4" />,
            hidden: !can("users", "export"),
            onClick: () => downloadCsv("users-selected", selection.selectedRows, userCsvColumns),
          },
          {
            label: "Delete",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !can("users", "delete"),
            disabled: selection.ids.includes(user?.id ?? ""),
            onClick: () => setDeleteTargets(selection.ids),
          },
        ]}
      />

      <BulkBar
        count={roleSelection.count}
        onClear={roleSelection.clear}
        selectAllFiltered={{
          total: customRoleRows.length,
          onSelectAll: () => roleSelection.toggleMany(customRoleRows.map((r) => ({ id: r.role, ...r })), true),
        }}
        actions={[
          {
            label: "Delete",
            icon: <Trash2 className="size-4" />,
            destructive: true,
            hidden: !isSuperAdmin,
            onClick: () => setDeleteRoleKeys(roleSelection.ids),
          },
        ]}
      />

      <ConfirmDialog
        open={!!deleteTargets}
        onOpenChange={(o) => !o && setDeleteTargets(null)}
        title={`Delete ${deleteTargets?.length ?? 0} record(s)?`}
        description="Selected users will lose access immediately. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteTargets) removeUser.mutate(deleteTargets);
          setDeleteTargets(null);
        }}
      />
      <ConfirmDialog
        open={!!deleteRoleKeys}
        onOpenChange={(o) => !o && setDeleteRoleKeys(null)}
        title={`Delete ${deleteRoleKeys?.length ?? 0} record(s)?`}
        description="Selected roles will be removed along with their permissions."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteRoleKeys) removeRole.mutate(deleteRoleKeys);
          setDeleteRoleKeys(null);
        }}
      />
    </div>
  );
}
