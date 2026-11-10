import { one } from "../config/database.js";

/**
 * Every table is mapped to a permission module and the
 * API layer checks `has_permission(user, module, action)` before touching it.
 */
export const TABLE_MODULE = {
  products: "products",
  brands: "products",
  categories: "products",
  stock_transactions: "products",
  customers: "customers",
  customer_vehicles: "vehicles",
  customer_ledger: "ledger",
  invoices: "invoices",
  invoice_items: "invoices",
  invoice_labor: "invoices",
  payments: "invoices",
  suppliers: "suppliers",
  supplier_payments: "suppliers",
  supplier_ledger: "ledger",
  purchases: "purchases",
  purchase_items: "purchases",
  expenses: "expenses",
  expense_categories: "expenses",
  bank_accounts: "bank",
  bank_transactions: "bank",
  system_settings: "settings",
  invoice_settings: "settings",
  audit_logs: "audit",
  profiles: "users",
  user_roles: "users",
  user_permissions: "users",
  role_permissions: "users",
  role_meta: "users",
  customer_balances: "customers",
  supplier_balances: "suppliers",
  bank_balances: "bank",
};

/** Tables any signed-in user may read (needed to render the shell / their own profile). */
const READABLE_BY_ANY_USER = new Set([
  "profiles",
  "user_roles",
  "user_permissions",
  "role_permissions",
  "role_meta",
  "system_settings",
  "invoice_settings",
]);

const ACTION_BY_METHOD = { GET: "view", HEAD: "view", POST: "create", PATCH: "edit", PUT: "edit", DELETE: "delete" };

export function actionFor(method) {
  return ACTION_BY_METHOD[method.toUpperCase()] || "view";
}

export async function hasPermission(userId, module, action) {
  if (!userId) return false;
  const row = await one("SELECT has_permission(?,?,?) AS ok", [userId, module, action]);
  return Number(row?.ok) === 1;
}

export async function hasRole(userId, role) {
  if (!userId) return false;
  const row = await one("SELECT has_role(?,?) AS ok", [userId, role]);
  return Number(row?.ok) === 1;
}

/** Throws 401/403 unless the caller may perform `action` on `tableName`. */
export async function authorizeTable(req, tableName, action) {
  const userId = req.auth?.userId;
  if (!userId) {
    const err = new Error("Authentication required");
    err.status = 401;
    err.code = "AUTH_REQUIRED";
    throw err;
  }
  const active = await one("SELECT is_active_user(?) AS ok", [userId]);
  if (Number(active?.ok) !== 1) {
    const err = new Error("Your account is inactive");
    err.status = 403;
    err.code = "42501";
    throw err;
  }
  if (action === "view" && READABLE_BY_ANY_USER.has(tableName)) return;

  const module = TABLE_MODULE[tableName];
  if (!module) {
    const err = new Error(`No access policy configured for "${tableName}"`);
    err.status = 403;
    err.code = "42501";
    throw err;
  }
  if (!(await hasPermission(userId, module, action))) {
    const err = new Error(`Permission denied: ${module}.${action}`);
    err.status = 403;
    err.code = "42501";
    throw err;
  }
}
