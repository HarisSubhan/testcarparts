import { healthCheck } from "../config/database.js";

export async function health(_req, res) {
  try {
    await healthCheck();
    return res.json({ status: "ok", database: "up", time: new Date().toISOString() });
  } catch (e) {
    return res.status(503).json({ status: "error", database: "down", message: e.message });
  }
}
