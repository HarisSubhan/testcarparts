import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { one, query } from "../config/database.js";
import {
  ACCESS_TTL,
  REFRESH_TTL,
  bearer,
  createRefreshToken,
  hashRefreshToken,
  loadUser,
  signAccessToken,
  toAppUser,
  verifyToken,
} from "../services/token.service.js";


function authError(res, status, message, code = "invalid_credentials") {
  return res.status(status).json({ error: code, error_description: message, message, code: status });
}

async function session(userRow) {
  const user = toAppUser(userRow);
  const access_token = signAccessToken({ id: userRow.id, email: userRow.email, user_metadata: user.user_metadata });
  const refresh_token = createRefreshToken();
  await query(
    "INSERT INTO auth_sessions (id,user_id,token_hash,expires_at) VALUES (?,?,?,DATE_ADD(NOW(3), INTERVAL ? SECOND))",
    [randomUUID(), userRow.id, hashRefreshToken(refresh_token), REFRESH_TTL],
  );
  return {
    access_token,
    token_type: "bearer",
    expires_in: ACCESS_TTL,
    expires_at: Math.floor(Date.now() / 1000) + ACCESS_TTL,
    refresh_token,
    user,
  };
}

/** Finds an account by login email, profile email or username (all case-insensitive). */
export async function findAccount(identifier) {
  return one(
    `SELECT u.id,u.email,u.encrypted_password
       FROM app_users u LEFT JOIN profiles p ON p.id=u.id
      WHERE LOWER(u.email)=? OR LOWER(p.email)=? OR LOWER(p.username)=?
      ORDER BY (LOWER(u.email)=?) DESC LIMIT 1`,
    [identifier, identifier, identifier, identifier],
  );
}

/** Rejects an email or username that already belongs to a different account. */
export async function assertUniqueCredentials(userId, { email, username }) {
  if (email) {
    const e = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw Object.assign(new Error("Enter a valid email address"), { status: 400 });
    const taken = await one(
      "SELECT u.id FROM app_users u LEFT JOIN profiles p ON p.id=u.id WHERE u.id<>? AND (LOWER(u.email)=? OR LOWER(p.email)=? OR LOWER(p.username)=?) LIMIT 1",
      [userId, e, e, e],
    );
    if (taken) throw Object.assign(new Error("This email is already used by another account"), { status: 422 });
  }
  if (username !== undefined && username !== null) {
    const u = String(username).trim().toLowerCase();
    if (!u) throw Object.assign(new Error("Username cannot be empty"), { status: 400 });
    if (/\s|@/.test(u)) throw Object.assign(new Error("Username cannot contain spaces or @"), { status: 400 });
    const taken = await one(
      "SELECT u.id FROM app_users u LEFT JOIN profiles p ON p.id=u.id WHERE u.id<>? AND (LOWER(p.username)=? OR LOWER(u.email)=?) LIMIT 1",
      [userId, u, u],
    );
    if (taken) throw Object.assign(new Error("This username is already taken"), { status: 422 });
  }
}

export async function login(req, res, next) {
  try {
    // "email" is kept as the field name for compatibility; it may hold an email OR a username.
    const identifier=String(req.body?.identifier??req.body?.email??"").trim().toLowerCase(); const password=String(req.body?.password||"");
    if(!identifier||!password)return authError(res,400,"Username or email and password are required","invalid_request");
    const account=await findAccount(identifier);
    if(!account||!(await bcrypt.compare(password,account.encrypted_password)))return authError(res,400,"Invalid login credentials");
    const profile=await one("SELECT status FROM profiles WHERE id=?",[account.id]);
    if(profile?.status!=="active")return authError(res,403,"This account has been deactivated","user_inactive");
    await query("UPDATE app_users SET last_sign_in_at=NOW(3) WHERE id=?",[account.id]);
    const row=await loadUser(account.id); await query("CALL log_audit(?,?,?,?,?)",[account.id,"login","auth",account.email,"Successful login"]);
    return res.json(await session(row));
  } catch(error){return next(error)}
}
export async function refresh(req,res,next){
  try {
    const raw = String(req.body?.refresh_token || "");
    if (!raw) return authError(res, 400, "Missing refresh token", "invalid_request");
    const stored = await one(
      `SELECT s.id,s.user_id FROM auth_sessions s
        JOIN profiles p ON p.id=s.user_id
       WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>NOW(3) AND p.status='active'`,
      [hashRefreshToken(raw)],
    );
    if (!stored) return authError(res, 401, "Invalid or expired refresh token", "invalid_grant");
    await query("UPDATE auth_sessions SET revoked_at=NOW(3) WHERE id=?", [stored.id]);
    const row = await loadUser(stored.user_id);
    if (!row) return authError(res, 401, "User not found", "invalid_grant");
    return res.json(await session(row));
  } catch(error){return next(error)}
}

// Return the authenticated account
export async function getUser(req, res, next) {
  try {
    const token = bearer(req);
    if (!token) return authError(res, 401, "Missing token", "invalid_token");
    let claims;
    try {
      claims = verifyToken(token);
    } catch {
      return authError(res, 401, "Invalid or expired token", "invalid_token");
    }
    const row = await loadUser(claims.sub);
    if (!row) return authError(res, 404, "User not found", "user_not_found");
    return res.json(toAppUser(row));
  } catch (e) {
    return next(e);
  }
}

// Change the authenticated account
export async function updateUser(req, res, next) {
  try {
    const uid = req.auth?.userId;
    if (!uid) return authError(res, 401, "Authentication required", "invalid_token");
    const { password, email, data } = req.body || {};
    if (password) {
      if (String(password).length < 6) return authError(res, 400, "Password must be at least 6 characters", "weak_password");
      await query("UPDATE app_users SET encrypted_password = ?, updated_at = NOW(3) WHERE id = ?", [
       await bcrypt.hash(String(password), 12),
        uid,
      ]);
    }
    await assertUniqueCredentials(uid, { email, username: data?.username });
    if (email) {
      // Login email and profile email are always written together so both stay valid.
      const e = String(email).trim().toLowerCase();
      await query("UPDATE app_users SET email = ?, updated_at = NOW(3) WHERE id = ?", [e, uid]);
      await query("UPDATE profiles SET email = ?, updated_at = NOW(3) WHERE id = ?", [e, uid]);
    }
    if (data && typeof data === "object") {
      if (data.full_name !== undefined) await query("UPDATE profiles SET full_name = ? WHERE id = ?", [data.full_name, uid]);
      if (data.username !== undefined) await query("UPDATE profiles SET username = ? WHERE id = ?", [String(data.username).trim(), uid]);
    }
    const row = await loadUser(uid);
    return res.json(toAppUser(row));
  } catch (e) {
    return next(e);
  }
}

export async function logout(req, res, next) {
  try {
    const raw = String(req.body?.refresh_token || "");
    if (raw) await query("UPDATE auth_sessions SET revoked_at=NOW(3) WHERE token_hash=?", [hashRefreshToken(raw)]);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}

