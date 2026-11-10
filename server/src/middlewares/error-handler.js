/** Final error middleware — converts MySQL / app errors into API responses. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  const status = err.status || (err.code && String(err.code).startsWith("ER_") ? 400 : 500);
  if (status >= 500) console.error(err);
  const message =
    err.sqlMessage?.replace(/^.*?MESSAGE_TEXT\s*=\s*/i, "") || err.message || "Internal server error";
  res.status(status).json({
    code: err.code || "P0001",
    message,
    details: err.sqlState || null,
    hint: null,
  });
}
