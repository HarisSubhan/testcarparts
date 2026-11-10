import { randomUUID } from "node:crypto";
import { query } from "../config/database.js";
import { assertColumn, hasColumn, relation, table } from "../config/schema.js";
import { authorizeTable } from "./acl.service.js";


const OPERATORS = {
  eq: "=",
  neq: "<>",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
  like: "LIKE",
  ilike: "LIKE",
};

function badRequest(message, code = "API100") {
  const err = new Error(message);
  err.status = 400;
  err.code = code;
  return err;
}

/** `*abc*` (application wildcard) -> `%abc%` */
function likeValue(v) {
  return String(v).replace(/\*/g, "%");
}

function splitTopLevel(input, separator = ",") {
  const out = [];
  let depth = 0;
  let current = "";
  for (const ch of input) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === separator && depth === 0) {
      out.push(current);
      current = "";
    } else current += ch;
  }
  if (current.trim() !== "") out.push(current);
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Columns MySQL stores as 0/1: tinyint(1), boolean, bit. */
function isBooleanColumn(tableName, column) {
  const info = table(tableName).columns.get(column);
  if (!info) return false;
  if (info.type === "boolean" || info.type === "bit") return true;
  return info.type === "tinyint" && /\(\s*1\s*\)/.test(String(info.columnType || ""));
}

/**
 * The browser sends booleans as the words `true` / `false`. MySQL compares
 * those words against a 0/1 column as the number 0, so `id=eq.true` matched
 * nothing. Map the words to 1 / 0 for 0/1 columns only; everything else is
 * passed through untouched.
 */
function booleanValue(tableName, column, value) {
  if (typeof value !== "string") return value;
  const v = value.trim();
  if (!/^(true|false)$/i.test(v)) return value;
  if (!isBooleanColumn(tableName, column)) return value;
  return /^true$/i.test(v) ? 1 : 0;
}

/** Turn `col=eq.5` / `col=in.(1,2)` / `col=not.is.null` into SQL + params. */
function condition(tableName, column, raw) {
  assertColumn(tableName, column);
  let rest = String(raw);
  let negate = false;
  if (rest.startsWith("not.")) {
    negate = true;
    rest = rest.slice(4);
  }
  const dot = rest.indexOf(".");
  if (dot === -1) throw badRequest(`Malformed filter for "${column}"`);
  const op = rest.slice(0, dot);
  const value = rest.slice(dot + 1);
  const col = `\`${column}\``;
  let sql;
  let params = [];

  if (op === "is") {
    const v = value.toLowerCase();
    if (v === "null") sql = `${col} IS ${negate ? "NOT " : ""}NULL`;
    else {
      sql = `${col} ${negate ? "<>" : "="} ?`;
      params = [v === "true" ? 1 : 0];
    }
    return { sql, params };
  }
  if (op === "in") {
    const list = value.replace(/^\(/, "").replace(/\)$/, "");
    const items = splitTopLevel(list).map((s) => s.replace(/^"|"$/g, ""));
    if (items.length === 0) return { sql: negate ? "1=1" : "1=0", params: [] };
    sql = `${col} ${negate ? "NOT IN" : "IN"} (${items.map(() => "?").join(",")})`;
    return { sql, params: items.map((s) => booleanValue(tableName, column, s)) };
  }
  if (op in OPERATORS) {
    const v = op === "like" || op === "ilike" ? likeValue(value) : value;
    sql = `${col} ${OPERATORS[op]} ?`;
    if (negate) sql = `NOT (${sql})`;
    return { sql, params: [booleanValue(tableName, column, v)] };
  }
  throw badRequest(`Unsupported operator "${op}"`);
}

/** `or=(a.eq.1,b.ilike.*x*)` */
function orCondition(tableName, raw) {
  const inner = String(raw).replace(/^\(/, "").replace(/\)$/, "");
  const parts = splitTopLevel(inner);
  const built = parts.map((p) => {
    const dot = p.indexOf(".");
    const column = p.slice(0, dot);
    return condition(tableName, column, p.slice(dot + 1));
  });
  return {
    sql: `(${built.map((b) => b.sql).join(" OR ")})`,
    params: built.flatMap((b) => b.params),
  };
}

const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

function buildWhere(tableName, q) {
  const clauses = [];
  const params = [];
  for (const [key, rawValue] of Object.entries(q)) {
    if (RESERVED.has(key)) continue;
    const values = Array.isArray(rawValue) ? rawValue : [rawValue];
    for (const value of values) {
      if (key === "or") {
        const c = orCondition(tableName, value);
        clauses.push(c.sql);
        params.push(...c.params);
      } else if (key === "and") {
        const inner = String(value).replace(/^\(/, "").replace(/\)$/, "");
        for (const p of splitTopLevel(inner)) {
          const dot = p.indexOf(".");
          const c = condition(tableName, p.slice(0, dot), p.slice(dot + 1));
          clauses.push(c.sql);
          params.push(...c.params);
        }
      } else {
        const c = condition(tableName, key, value);
        clauses.push(c.sql);
        params.push(...c.params);
      }
    }
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "", params };
}

/** select=id,name,customers(name) -> { columns, embeds } */
function parseSelect(tableName, select) {
  const raw = (select || "*").trim();
  const parts = splitTopLevel(raw);
  const columns = [];
  const embeds = [];
  for (const part of parts) {
    const m = part.match(/^([a-zA-Z0-9_]+)\s*(?::\s*([a-zA-Z0-9_]+))?\s*\((.*)\)$/s);
    if (m) {
      const target = m[2] || m[1];
      const alias = m[1];
      const rel = relation(tableName, target);
      if (!rel) throw badRequest(`Could not find a relationship between "${tableName}" and "${target}"`);
      embeds.push({ alias, target, rel, select: m[3] });
      continue;
    }
    const aliased = part.split(":");
    const name = (aliased[1] || aliased[0]).trim();
    const alias = aliased[1] ? aliased[0].trim() : null;
    if (name === "*") columns.push({ name: "*", alias: null });
    else {
      assertColumn(tableName, name);
      columns.push({ name, alias });
    }
  }
  if (columns.length === 0) columns.push({ name: "*", alias: null });
  return { columns, embeds };
}

function selectList(tableName, columns) {
  return columns
    .map((c) => (c.name === "*" ? "*" : `\`${c.name}\`${c.alias ? ` AS \`${c.alias}\`` : ""}`))
    .join(", ");
}

function buildOrder(tableName, order) {
  if (!order) return "";
  const parts = splitTopLevel(String(order)).map((p) => {
    const [col, ...mods] = p.split(".");
    assertColumn(tableName, col);
    const desc = mods.includes("desc");
    const nulls = mods.includes("nullsfirst") ? "IS NOT NULL" : mods.includes("nullslast") ? "IS NULL" : null;
    const dir = desc ? "DESC" : "ASC";
    return nulls ? `\`${col}\` ${nulls}, \`${col}\` ${dir}` : `\`${col}\` ${dir}`;
  });
  return `ORDER BY ${parts.join(", ")}`;
}

/**
 * Embeds are resolved with a second query keyed on the parent's FK column, so
 * that column has to be present even when the caller did not ask for it.
 */
function withEmbedKeys(tableName, columns, embeds) {
  if (columns.some((c) => c.name === "*")) return { columns, hidden: [] };
  const hidden = [];
  const out = [...columns];
  for (const e of embeds) {
    if (!out.some((c) => c.name === e.rel.localKey && !c.alias)) {
      out.push({ name: e.rel.localKey, alias: null });
      hidden.push(e.rel.localKey);
    }
  }
  return { columns: out, hidden };
}

function stripHidden(rows, hidden) {
  if (hidden.length === 0) return rows;
  for (const r of rows) for (const h of hidden) delete r[h];
  return rows;
}

async function attachEmbeds(req, tableName, rows, embeds) {
  for (const e of embeds) {
    await authorizeTable(req, e.target, "view");
    const { columns } = parseSelect(e.target, e.select);
    const keys = [...new Set(rows.map((r) => r[e.rel.localKey]).filter((v) => v !== null && v !== undefined))];
    if (keys.length === 0) {
      for (const r of rows) r[e.alias] = e.rel.many ? [] : null;
      continue;
    }
    const wildcard = columns.some((c) => c.name === "*");
    const keyRequested = wildcard || columns.some((c) => c.name === e.rel.remoteKey && !c.alias);
    const cols = wildcard ? "*" : `${selectList(e.target, columns)}, \`${e.rel.remoteKey}\``;
    const related = await query(
      `SELECT ${cols} FROM \`${e.target}\` WHERE \`${e.rel.remoteKey}\` IN (${keys.map(() => "?").join(",")})`,
      keys,
    );
    const index = new Map();
    for (const r of related) {
      const k = r[e.rel.remoteKey];
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(r);
    }
    if (!keyRequested) for (const r of related) delete r[e.rel.remoteKey];
    for (const r of rows) {
      const matches = index.get(r[e.rel.localKey]) || [];
      r[e.alias] = e.rel.many ? matches : (matches[0] ?? null);
    }
  }
  return rows;
}

function preferences(req) {
  const prefer = String(req.headers.prefer || "");
  return {
    representation: prefer.includes("return=representation"),
    countExact: /count=(exact|planned|estimated)/.test(prefer),
    merge: prefer.includes("resolution=merge-duplicates"),
    ignoreDuplicates: prefer.includes("resolution=ignore-duplicates"),
    singleObject: String(req.headers.accept || "").includes("vnd.app.object"),
  };
}

function respond(req, res, rows, { count = null, status = 200 } = {}) {
  const { singleObject } = preferences(req);
  if (count !== null) {
    const from = 0;
    const to = Math.max(rows.length - 1, 0);
    res.setHeader("Content-Range", `${from}-${to}/${count}`);
  }
  if (singleObject) {
    if (rows.length === 0) {
      return res.status(406).json({
        code: "API116",
        message: "JSON object requested, multiple (or no) rows returned",
        details: "Results contain 0 rows",
        hint: null,
      });
    }
    if (rows.length > 1) {
      return res.status(406).json({
        code: "API116",
        message: "JSON object requested, multiple (or no) rows returned",
        details: `Results contain ${rows.length} rows`,
        hint: null,
      });
    }
    return res.status(status).json(rows[0]);
  }
  return res.status(status).json(rows);
}

function normalizeValue(tableName, column, value) {
  const info = table(tableName).columns.get(column);
  if (value === undefined) return undefined;
  if (info?.json && value !== null && typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString().slice(0, 19).replace("T", " ");
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value) && info?.type !== "date") {
    return value.replace("T", " ").replace(/(\.\d{3})?Z$/, "");
  }
  return value;
}

/** Fills the UUID primary key the way `gen_random_uuid()` used to. */
function withGeneratedId(tableName, row) {
  const meta = table(tableName);
  const pk = meta.pk[0];
  if (pk && meta.columns.get(pk)?.isUuid && (row[pk] === undefined || row[pk] === null)) {
    return { ...row, [pk]: randomUUID() };
  }
  return row;
}

export {
  badRequest,
  likeValue,
  splitTopLevel,
  condition,
  orCondition,
  buildWhere,
  parseSelect,
  selectList,
  buildOrder,
  withEmbedKeys,
  stripHidden,
  attachEmbeds,
  preferences,
  respond,
  normalizeValue,
  withGeneratedId,
};
