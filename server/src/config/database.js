import mysql from "mysql2/promise";
import { config } from "./env.js";

/** Shared MySQL connection pool. */
export const pool = mysql.createPool({
  socketPath: config.db.socketPath,
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  waitForConnections: true,
  connectionLimit: config.db.poolSize,
  maxIdle: Math.min(2, config.db.poolSize),
  idleTimeout: config.db.idleMs,
  queueLimit: 100,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  charset: "utf8mb4_unicode_ci",
  dateStrings: ["DATE"],
  timezone: "Z",
  multipleStatements: false,
});

export async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] ?? null;
}

/** Run a callback inside a transaction. */
export async function tx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) {
    try {
      await conn.rollback();
    } catch {
      /* ignore */
    }
    throw e;
  } finally {
    conn.release();
  }
}

export async function healthCheck() {
  await pool.query("SELECT 1");
  return true;
}
