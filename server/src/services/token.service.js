import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import { config } from "../config/env.js";
import { one } from "../config/database.js";

export const JWT_SECRET = config.jwt.secret;
export const ACCESS_TTL = config.jwt.accessTtl;
export const REFRESH_TTL = config.jwt.refreshTtl;

export function signAccessToken(user) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: "authenticated",
      aud: "authenticated",
      iat: now,
      exp: now + ACCESS_TTL,
      user_metadata: user.user_metadata || {},
      app_metadata: { provider: "email" },
    },
    JWT_SECRET,
    { algorithm: "HS256" },
  );
}

export function createRefreshToken() {
  return randomBytes(48).toString("base64url");
}

export function hashRefreshToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
}

/**
 * Reads the access token. Many shared hosts (Apache/LiteSpeed + Passenger on cPanel)
 * strip the Authorization header before it reaches Node, which made every request after
 * login look anonymous and trapped users on the sign-in screen. The browser therefore
 * also sends the token in X-Access-Token, which hosts pass through untouched.
 */
export function bearer(req) {
  const h = req.headers.authorization || "";
  if (h.startsWith("Bearer ")) return h.slice(7).trim() || null;
  const alt = req.headers["x-access-token"];
  return typeof alt === "string" && alt.trim() ? alt.trim() : null;
}

export function requireUser(req) {
  if (!req.auth?.userId) {
    const err = new Error("Invalid or expired token");
    err.status = 401;
    err.code = "AUTH_REQUIRED";
    throw err;
  }
  return req.auth.userId;
}

export async function loadUser(id) {
  return one(
    `SELECT u.id, u.email, u.created_at, u.last_sign_in_at, u.email_confirmed_at,
            p.username, p.full_name, p.phone, p.status
       FROM app_users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?`,
    [id],
  );
}

/** Public account shape returned to the browser. */
export function toAppUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    aud: "authenticated",
    role: "authenticated",
    email: row.email,
    email_confirmed_at: row.email_confirmed_at,
    phone: row.phone || "",
    confirmed_at: row.email_confirmed_at,
    last_sign_in_at: row.last_sign_in_at,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { username: row.username, full_name: row.full_name },
    identities: [],
    created_at: row.created_at,
    updated_at: row.created_at,
  };
}
