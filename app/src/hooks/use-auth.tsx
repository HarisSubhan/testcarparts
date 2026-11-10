import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, type AppSession as Session, type AppUser as User } from "@/lib/api-client";

export type AppRole = "super_admin" | "admin" | "manager" | "cashier" | "viewer";

export interface Profile {
  id: string;
  username: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  avatar_url: string | null;
  status: "active" | "inactive";
}

export type PermAction =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "import"
  | "export"
  | "print"
  | "cancel"
  | "payment"
  | "permissions";

interface AuthCtx {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  roles: AppRole[];
  isSuperAdmin: boolean;
  permissions: Set<string>;
  loading: boolean;
  can: (module: string, action: PermAction) => boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const loadContext = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      setRoles([]);
      setPermissions(new Set());
      return;
    }
    const [{ data: prof }, { data: roleRows }] = await Promise.all([
      api.from("profiles").select("*").eq("id", userId).maybeSingle(),
      api.from("user_roles").select("role").eq("user_id", userId),
    ]);
    const userRoles = (roleRows ?? []).map((r) => r.role as AppRole);
    setProfile((prof as Profile | null) ?? null);
    setRoles(userRoles);

    const perms = new Set<string>();
    if (userRoles.includes("super_admin")) {
      setPermissions(perms); // super admin bypasses via can()
      return;
    }
    if (userRoles.length) {
      const { data: rp } = await api
        .from("role_permissions")
        .select("module, action")
        .in("role", userRoles);
      (rp ?? []).forEach((p) => perms.add(`${p.module}.${p.action}`));
    }
    const { data: up } = await api
      .from("user_permissions")
      .select("module, action, allowed")
      .eq("user_id", userId);
    (up ?? []).forEach((p) => {
      const key = `${p.module}.${p.action}`;
      if (p.allowed) perms.add(key);
      else perms.delete(key);
    });
    setPermissions(perms);
  }, []);

  useEffect(() => {
    let active = true;
    const { data: sub } = api.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      setSession(next);
      if (event === "SIGNED_OUT") {
        setProfile(null);
        setRoles([]);
        setPermissions(new Set());
        return;
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "INITIAL_SESSION") {
        setTimeout(() => {
          void loadContext(next?.user?.id);
        }, 0);
      }
    });

    void (async () => {
      const { data } = await api.auth.getSession();
      if (!active) return;
      setSession(data.session);
      await loadContext(data.session?.user?.id);
      setLoading(false);
    })();

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadContext]);

  const isSuperAdmin = roles.includes("super_admin");

  const can = useCallback(
    (module: string, action: PermAction) => {
      if (!profile || profile.status !== "active") return false;
      if (isSuperAdmin) return true;
      return permissions.has(`${module}.${action}`);
    },
    [isSuperAdmin, permissions, profile],
  );

  const refresh = useCallback(async () => {
    const { data } = await api.auth.getSession();
    await loadContext(data.session?.user?.id);
  }, [loadContext]);

  const signOut = useCallback(async () => {
    try {
      await api.rpc("log_audit", { _action: "logout", _module: "auth" });
    } catch {
      /* non-blocking */
    }
    await api.auth.signOut();
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      roles,
      isSuperAdmin,
      permissions,
      loading,
      can,
      refresh,
      signOut,
    }),
    [session, profile, roles, isSuperAdmin, permissions, loading, can, refresh, signOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function usePermission(module: string, action: PermAction) {
  const { can } = useAuth();
  return can(module, action);
}
