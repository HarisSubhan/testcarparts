import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Load server/.env no matter which folder the process starts in (cPanel starts it from the app root).
dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.env") });
dotenv.config(); // also honour a .env in the working directory, without overriding values above

/**
 * Single source of truth for every environment variable used by the API.
 * Import `config` instead of reading process.env in feature code.
 */
const num = (value, fallback) => (value === undefined || value === "" ? fallback : Number(value));

export const config = {
  env: process.env.NODE_ENV || "development",
  port: num(process.env.PORT, 8787),
  // Same-origin by default: the API and the app share one URL, so no CORS is needed.
  // Set CORS_ORIGIN only if some *other* site must call this API.
  corsOrigins: (process.env.CORS_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean),

  db: {
    socketPath: process.env.DB_SOCKET || undefined,
    host: process.env.DB_HOST || "127.0.0.1",
    port: num(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "carparts_pos",
    // Small pool suits shared hosting; idle connections are closed after DB_IDLE_MS.
    poolSize: num(process.env.DB_POOL, 5),
    idleMs: num(process.env.DB_IDLE_MS, 60000),
  },

  jwt: {
    secret: process.env.JWT_SECRET || "change-me-in-production",
    accessTtl: num(process.env.ACCESS_TOKEN_TTL, 3600),
    refreshTtl: num(process.env.REFRESH_TOKEN_TTL, 60 * 60 * 24 * 30),
  },

  logging: {
    // Off by default in production to save disk and CPU; set LOG_REQUESTS=true to debug.
    requests: process.env.LOG_REQUESTS ? process.env.LOG_REQUESTS === "true" : (process.env.NODE_ENV || "development") !== "production",
  },
};

/** Refuses to start production with insecure placeholder configuration. */
export function assertProductionConfig() {
  if (config.env !== "production") return;
  const problems = [];
  if (config.jwt.secret.length < 32) problems.push("JWT_SECRET must be a long random string");
  if (config.db.password.length < 8) problems.push("DB_PASSWORD must be configured");
  if (config.corsOrigins.includes("*")) problems.push("CORS_ORIGIN cannot be * in production (leave it empty for single-URL hosting)");
  if (problems.length) {
    throw new Error(`[config] Insecure production configuration: ${problems.join("; ")}`);
  }
}
