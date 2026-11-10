import { one } from "../config/database.js";

/**
 * Whitelisted MySQL routines exposed over `/api/v1/actions/:name`.
 * The authenticated user id is passed as the first argument of every routine.
 */
const ROUTINES = {
  // read-only helpers (SQL functions)
  has_permission: {
    kind: "function",
    call: async (uid, args) =>
      Number((await one("SELECT has_permission(?,?,?) AS v", [args._user_id || uid, args._module, args._action]))?.v) === 1,
  },
  has_role: {
    kind: "function",
    call: async (uid, args) => Number((await one("SELECT has_role(?,?) AS v", [args._user_id || uid, args._role]))?.v) === 1,
  },
  is_active_user: {
    kind: "function",
    call: async (uid, args) => Number((await one("SELECT is_active_user(?) AS v", [args._user_id || uid]))?.v) === 1,
  },

  // procedures
  log_audit: {
    kind: "procedure",
    sql: "CALL log_audit(?,?,?,?,?)",
    args: (uid, a) => [uid, a._action, a._module, a._reference ?? null, a._details ?? null],
    returnsRow: false,
  },
  create_invoice: {
    kind: "procedure",
    sql: "CALL create_invoice(?,?)",
    args: (uid, a) => [uid, JSON.stringify(a.payload ?? {})],
  },
  cancel_invoice: {
    kind: "procedure",
    sql: "CALL cancel_invoice(?,?,?)",
    args: (uid, a) => [uid, a._invoice_id, a._reason ?? null],
  },
  receive_customer_payment: {
    kind: "procedure",
    sql: "CALL receive_customer_payment(?,?)",
    args: (uid, a) => [uid, JSON.stringify(a.payload ?? {})],
  },
  create_purchase: {
    kind: "procedure",
    sql: "CALL create_purchase(?,?)",
    args: (uid, a) => [uid, JSON.stringify(a.payload ?? {})],
  },
  cancel_purchase: {
    kind: "procedure",
    sql: "CALL cancel_purchase(?,?,?)",
    args: (uid, a) => [uid, a._purchase_id, a._reason ?? null],
  },
  pay_supplier: {
    kind: "procedure",
    sql: "CALL pay_supplier(?,?)",
    args: (uid, a) => [uid, JSON.stringify(a.payload ?? {})],
  },
  generate_split_invoices: {
    kind: "procedure",
    sql: "CALL generate_split_invoices(?,?,?)",
    args: (uid, a) => [uid, a._invoice_id, Number(a._count ?? 2)],
  },
  create_custom_role: {
    kind: "procedure",
    sql: "CALL create_custom_role(?,?,?,?)",
    args: (uid, a) => [uid, a._key ?? null, a._label, a._description ?? null],
  },
  update_role_meta: {
    kind: "procedure",
    sql: "CALL update_role_meta(?,?,?,?,?)",
    args: (uid, a) => [uid, a._role, a._label ?? null, a._description ?? null, a._is_active === false ? 0 : 1],
    returnsRow: false,
  },
  delete_custom_role: {
    kind: "procedure",
    sql: "CALL delete_custom_role(?,?)",
    args: (uid, a) => [uid, a._role],
  },
  set_role_permissions: {
    kind: "procedure",
    sql: "CALL set_role_permissions(?,?,?)",
    args: (uid, a) => [uid, a._role, JSON.stringify(a._perms ?? [])],
    returnsRow: false,
  },
};

export { ROUTINES };
