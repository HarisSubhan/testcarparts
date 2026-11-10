import { config } from "../config/env.js";

/** Compact one-line access log; disable with LOG_REQUESTS=false. */
export function requestLogger(req, res, next) {
  if (!config.logging.requests) return next();
  const started = Date.now();
  res.on("finish", () => {
    console.log(`${req.method} ${req.originalUrl.split("?")[0]} ${res.statusCode} ${Date.now() - started}ms`);
  });
  return next();
}
