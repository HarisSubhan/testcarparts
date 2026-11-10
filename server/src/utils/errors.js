/** Helpers for throwing errors the error-handler middleware understands. */
export function httpError(status, message, code = "P0001") {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

export const badRequest = (m, code = "PGRST100") => httpError(400, m, code);
export const unauthorized = (m = "Authentication required") => httpError(401, m, "PGRST301");
export const forbidden = (m = "Permission denied") => httpError(403, m, "42501");
export const notFoundError = (m = "Not found") => httpError(404, m, "42P01");
