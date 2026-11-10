/**
 * Staff administration — self-hosted build.
 *
 * These call the Node API server (server/) directly from the browser using the
 * signed-in user's access token; permissions are enforced server-side in
 * `server/src/controllers/admin-users.controller.js`. No SSR / server
 * functions and no cloud environment variables are involved.
 */
import { api } from "@/lib/api-client";

const API_URL = "/api/v1"; // same server, same URL

async function adminFetch(path: string, init: RequestInit = {}) {
  const { data } = await api.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your session has expired — please sign in again");
  const res = await fetch(`${API_URL}/auth/admin${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-Access-Token": token,
      ...(init.headers ?? {}),
    },
  });
  const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string; msg?: string; id?: string };
  if (!res.ok) throw new Error(body.message || body.error || body.msg || "Request failed");
  return body;
}

export interface NewUserInput {
  email: string;
  password: string;
  username: string;
  full_name?: string;
  phone?: string;
  role: string;
  status?: "active" | "inactive";
}

export async function adminCreateUser({ data }: { data: NewUserInput }) {
  if (!data.email || !data.password || data.password.length < 6) {
    throw new Error("Email and a password of at least 6 characters are required");
  }
  const created = await adminFetch("/users", {
    method: "POST",
    body: JSON.stringify({
      email: data.email.trim(),
      password: data.password,
      username: data.username.trim(),
      full_name: data.full_name?.trim() || null,
      phone: data.phone?.trim() || null,
      role: data.role,
      status: data.status ?? "active",
    }),
  });
  return { id: created.id as string };
}

export async function adminSetPassword({ data }: { data: { userId: string; password: string } }) {
  if (data.password.length < 6) throw new Error("Password must be at least 6 characters");
  await adminFetch(`/users/${data.userId}`, { method: "PUT", body: JSON.stringify({ password: data.password }) });
  return { ok: true };
}

export async function adminDeleteUser({ data }: { data: { userId: string } }) {
  const { data: roleRow } = await api
    .from("user_roles")
    .select("role")
    .eq("user_id", data.userId)
    .maybeSingle();
  if ((roleRow as { role?: string } | null)?.role === "super_admin") {
    throw new Error("The Super Admin account cannot be deleted");
  }
  await adminFetch(`/users/${data.userId}`, { method: "DELETE" });
  return { ok: true };
}
