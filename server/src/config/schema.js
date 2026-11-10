import { query } from "./database.js";
import { config } from "./env.js";

/**
 * Reads the live MySQL schema once at boot so the data layer can
 *  - validate table / column names (SQL-injection safe allow-list)
 *  - generate UUID primary keys for browser-created records
 *  - resolve embedded selects, e.g. select=*,customers(name)
 */
export const schema = {
  tables: new Map(), // name -> { columns: Map<name, info>, pk: string[] }
  fks: [], // { table, column, refTable, refColumn }
};

export async function loadSchema() {
  const db = config.db.database;

  const cols = await query(
    `SELECT TABLE_NAME t, COLUMN_NAME c, DATA_TYPE dt, COLUMN_TYPE ct, IS_NULLABLE nul,
            COLUMN_KEY ck, COLUMN_DEFAULT df, CHARACTER_MAXIMUM_LENGTH len
       FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?`,
    [db],
  );
  for (const r of cols) {
    if (!schema.tables.has(r.t)) schema.tables.set(r.t, { columns: new Map(), pk: [] });
    const t = schema.tables.get(r.t);
    t.columns.set(r.c, {
      type: r.dt,
      columnType: r.ct,
      nullable: r.nul === "YES",
      isUuid: r.dt === "char" && Number(r.len) === 36,
      hasDefault: r.df !== null,
      json: r.dt === "json",
    });
    if (r.ck === "PRI") t.pk.push(r.c);
  }

  // views also show up in information_schema.COLUMNS — they are readable, not writable
  const views = await query(`SELECT TABLE_NAME t FROM information_schema.VIEWS WHERE TABLE_SCHEMA = ?`, [db]);
  for (const v of views) {
    const t = schema.tables.get(v.t);
    if (t) t.isView = true;
  }

  schema.fks = await query(
    `SELECT TABLE_NAME 'table', COLUMN_NAME 'column',
            REFERENCED_TABLE_NAME refTable, REFERENCED_COLUMN_NAME refColumn
       FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL`,
    [db],
  );

  return schema;
}

export function table(name) {
  const t = schema.tables.get(name);
  if (!t) {
    const err = new Error(`relation "${name}" does not exist`);
    err.status = 404;
    err.code = "42P01";
    throw err;
  }
  return t;
}

export function hasColumn(tableName, column) {
  return schema.tables.get(tableName)?.columns.has(column) ?? false;
}

export function assertColumn(tableName, column) {
  if (!hasColumn(tableName, column)) {
    const err = new Error(`column "${column}" of relation "${tableName}" does not exist`);
    err.status = 400;
    err.code = "42703";
    throw err;
  }
  return column;
}

/**
 * Find how `child` relates to `parent` (either direction), used for embeds.
 * Returns { many, localKey, remoteKey }.
 */
export function relation(parent, child) {
  const toParent = schema.fks.find((f) => f.table === child && f.refTable === parent);
  if (toParent) return { many: true, localKey: toParent.refColumn, remoteKey: toParent.column };
  const fromParent = schema.fks.find((f) => f.table === parent && f.refTable === child);
  if (fromParent) return { many: false, localKey: fromParent.column, remoteKey: fromParent.refColumn };
  return null;
}
