import { pool } from "../config/database.js";
import { hasPermission, hasRole } from "../services/acl.service.js";
import { ROUTINES } from "../services/rpc.service.js";

/** Executes a whitelisted MySQL stored routine: POST /api/v1/actions/:name */
export async function call(req, res, next) {
  try {
    const name = req.params.name;
    const routine = ROUTINES[name];
    if (!routine) {
      return res.status(404).json({ code: "API202", message: `Could not find the function public.${name}`, details: null, hint: null });
    }
    const uid = req.auth?.userId;
    if (!uid) {
      return res.status(401).json({ code: "API301", message: "Authentication required", details: null, hint: null });
    }
    const args = req.body || {};

    if (routine.kind === "function") {
      const value = await routine.call(uid, args);
      return res.json(value);
    }

    // extra guard rails on top of the checks the routines already perform
    if (name === "set_role_permissions" || name === "create_custom_role" || name === "delete_custom_role") {
      const allowed = (await hasPermission(uid, "users", "permissions")) || (await hasRole(uid, "super_admin"));
      if (!allowed) {
        return res.status(403).json({ code: "42501", message: "Permission denied: users.permissions", details: null, hint: null });
      }
    }

    const conn = await pool.getConnection();
    try {
      const [result] = await conn.query(routine.sql, routine.args(uid, args));
      // mysql2 returns [ [resultSetRows], OkPacket ] for CALLs that select
      const rows = Array.isArray(result) && Array.isArray(result[0]) ? result[0] : [];
      if (routine.returnsRow === false || rows.length === 0) return res.json(null);
      return res.json(rows.length === 1 ? rows[0] : rows);
    } finally {
      conn.release();
    }
  } catch (e) {
    return next(e);
  }
}
