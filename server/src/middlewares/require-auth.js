/** Rejects anonymous callers before a controller touches the database. */
export function requireAuth(req, res, next) {
  if (req.auth?.serviceRole || req.auth?.userId) return next();
  return res.status(401).json({
    code: "PGRST301",
    message: "Authentication required",
    details: null,
    hint: null,
  });
}
