import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import rateLimit from "express-rate-limit";
import { config } from "./config/env.js";
import routes from "./routes/index.js";
import { authenticate } from "./middlewares/authenticate.js";
import { requestLogger } from "./middlewares/request-logger.js";
import { notFound } from "./middlewares/not-found.js";
import { errorHandler } from "./middlewares/error-handler.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const spa = path.resolve(here, "../../app/dist");

/**
 * One server, one URL: the built app (app/dist) and the API (/api/v1/*) are served by
 * this same Express process, so the browser always talks to its own origin.
 */
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use(compression());
  if (config.corsOrigins.length) {
    app.use("/api", cors({ origin: config.corsOrigins, credentials: false, exposedHeaders: ["Content-Range"], allowedHeaders: ["Content-Type", "Authorization", "X-Access-Token", "Prefer", "Range", "Accept", "X-Allow-Empty"] }));
  }
  app.use(express.json({ limit: "2mb" }));
  app.use(requestLogger);
  app.use("/api", (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  app.use(authenticate);
  app.use("/api/v1/auth/login", rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }));
  app.use(routes);

  if (process.env.SERVE_SPA !== "false") {
    const indexFile = path.join(spa, "index.html");
    if (!fs.existsSync(indexFile)) console.warn(`[app] ${indexFile} not found — run "npm run build" in app/ first.`);
    // Hashed build files never change: cache them for a year. index.html is always revalidated.
    app.use("/assets", express.static(path.join(spa, "assets"), { immutable: true, maxAge: "365d", fallthrough: false }));
    app.use(express.static(spa, { index: false, maxAge: "1d" }));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/") || req.path === "/health") return next();
      res.set("Cache-Control", "no-cache");
      return res.sendFile(indexFile);
    });
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
