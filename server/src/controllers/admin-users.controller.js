import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { one, pool, query } from "../config/database.js";
import { loadUser, toAppUser } from "../services/token.service.js";
import { hasPermission } from "../services/acl.service.js";
import { assertUniqueCredentials } from "./auth.controller.js";


async function assertAdmin(req, action) {
  const uid = req.auth?.userId;
  if (!uid || !(await hasPermission(uid, "users", action))) {
    const err = new Error(`Permission denied: users.${action}`);
    err.status = 403;
    throw err;
  }
}

// POST /api/v1/auth/admin/users
export async function createUser(req, res, next) {
  try {
    await assertAdmin(req, "create");
    const { email, password, username, full_name, phone, role, status = "active" } = req.body || {};
    if (!email || !password || !username || !role || String(password).length < 6) {
      const err = new Error("Email, username, role and a password of at least 6 characters are required");
      err.status = 400;
      throw err;
    }
    await assertUniqueCredentials("", { email, username });
    const id = randomUUID();
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute(
        "INSERT INTO app_users (id,email,encrypted_password,email_confirmed_at) VALUES (?,?,?,NOW(3))",
        [id, String(email).trim().toLowerCase(), await bcrypt.hash(String(password), 12)],
      );
      await connection.execute(
        "INSERT INTO profiles (id,username,full_name,email,phone,status) VALUES (?,?,?,?,?,?)",
        [id, String(username).trim(), full_name || null, String(email).trim().toLowerCase(), phone || null, status],
      );
      await connection.execute("INSERT INTO user_roles (user_id,role) VALUES (?,?)", [id, role]);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    const row = await loadUser(id);
    return res.status(201).json(toAppUser(row));
  } catch (e) {
    return next(e);
  }
}

// PUT /api/v1/auth/admin/users/:id
export async function updateUser(req, res, next) {
  try {
    await assertAdmin(req, "edit");
    const { password, email, username } = req.body || {};
    await assertUniqueCredentials(req.params.id, { email, username });
    if (password) {
      if (String(password).length < 8) {
        const error = new Error("Password must be at least 8 characters");
        error.status = 400;
        throw error;
      }
      await query("UPDATE app_users SET encrypted_password = ?, updated_at = NOW(3) WHERE id = ?", [
        await bcrypt.hash(String(password), 12),
        req.params.id,
      ]);
    }
    if (email) {
      const e = String(email).trim().toLowerCase();
      await query("UPDATE app_users SET email = ?, updated_at = NOW(3) WHERE id = ?", [e, req.params.id]);
      await query("UPDATE profiles SET email = ?, updated_at = NOW(3) WHERE id = ?", [e, req.params.id]);
    }
    if (username) {
      await query("UPDATE profiles SET username = ?, updated_at = NOW(3) WHERE id = ?", [String(username).trim(), req.params.id]);
    }
    const row = await loadUser(req.params.id);
    return res.json(toAppUser(row));
  } catch (e) {
    return next(e);
  }
}

// DELETE /api/v1/auth/admin/users/:id
export async function deleteUser(req, res, next) {
  try {
    await assertAdmin(req, "delete");
    if (req.auth?.userId === req.params.id) {
      const err = new Error("You cannot delete your own account");
      err.status = 400;
      throw err;
    }
    await query("DELETE FROM app_users WHERE id = ?", [req.params.id]); // cascades to profile / roles
    return res.json({});
  } catch (e) {
    return next(e);
  }
}

// GET /api/v1/auth/admin/users
export async function listUsers(req, res, next) {
  try {
    await assertAdmin(req, "view");
    const rows = await query(
      `SELECT u.id, u.email, u.created_at, u.last_sign_in_at, u.email_confirmed_at,
              p.username, p.full_name, p.phone, p.status
         FROM app_users u LEFT JOIN profiles p ON p.id = u.id ORDER BY u.created_at`,
    );
    return res.json({ users: rows.map(toAppUser), aud: "authenticated" });
  } catch (e) {
    return next(e);
  }
}
