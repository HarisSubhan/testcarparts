import { createServer } from "node:http";
import { config, assertProductionConfig } from "./config/env.js";

/**
 * Starts the single-URL server. If the configuration or database is not ready, the process
 * still listens and shows a clear "setup problem" page instead of crashing — a crashed
 * process is what hosting panels report as "503 Service Unavailable".
 */
async function start() {
  try {
    assertProductionConfig();
    const { loadSchema } = await import("./config/schema.js");
    const { pool } = await import("./config/database.js");
    const { createApp } = await import("./app.js");
    const schema = await loadSchema();
    const http = createApp().listen(config.port, () => {
      console.log(`AutoParts POS listening on port ${config.port} [${config.env}]`);
      console.log(`Database ${config.db.database}: ${schema.tables.size} tables/views`);
    });
    const shutdown = () => http.close(async () => { await pool.end(); process.exit(0); });
    process.on("SIGTERM", shutdown);
    process.on("SIGINT", shutdown);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error("Startup failed. Check the environment variables and run the database setup.");
    console.error(reason);
    startSetupProblemServer(reason);
  }
}

function startSetupProblemServer(reason) {
  const safe = reason.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]);
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AutoParts POS — setup needed</title>
<body style="font-family:system-ui;background:#0b1424;color:#e6f1ff;display:grid;place-items:center;min-height:100vh;margin:0">
<div style="max-width:640px;padding:32px;border:1px solid #1e3a5f;border-radius:16px;background:#0f1d33">
<h1 style="margin:0 0 8px;color:#22d3ee">AutoParts POS is running, but setup is not finished</h1>
<p>The server could not connect to the database or is missing a setting.</p>
<pre style="white-space:pre-wrap;background:#081120;padding:12px;border-radius:8px;color:#fca5a5">${safe}</pre>
<p>Check DB_HOST, DB_USER, DB_PASSWORD, DB_NAME and JWT_SECRET in the hosting Environment variables, make sure the database tables are imported, then redeploy or restart.</p>
</div></body>`;
  createServer((req, res) => {
    const isApi = (req.url || "").startsWith("/api/");
    res.writeHead(503, { "content-type": isApi ? "application/json" : "text/html; charset=utf-8", "retry-after": "30" });
    res.end(isApi ? JSON.stringify({ error: "setup_incomplete", message: reason }) : html);
  }).listen(config.port, () => console.log(`AutoParts POS setup page on port ${config.port}`));
}

start();
