import { pool, query } from "../config/database.js";
import { hasColumn, table } from "../config/schema.js";
import { actionFor, authorizeTable } from "../services/acl.service.js";
import {
  attachEmbeds,
  badRequest,
  buildOrder,
  buildWhere,
  normalizeValue,
  parseSelect,
  preferences,
  respond,
  selectList,
  stripHidden,
  withEmbedKeys,
  withGeneratedId,
} from "../services/query-builder.service.js";

/** Generic application-compatible CRUD controller. Table name comes from the URL. */
export async function list(req, res, next) {
  try {
    const name = req.params.table;
    table(name);
    await authorizeTable(req, name, "view");
    const parsed = parseSelect(name, req.query.select);
    const embeds = parsed.embeds;
    const { columns, hidden } = withEmbedKeys(name, parsed.columns, embeds);
    const where = buildWhere(name, req.query);
    const order = buildOrder(name, req.query.order);

    let limit = req.query.limit ? Number(req.query.limit) : null;
    let offset = req.query.offset ? Number(req.query.offset) : 0;
    const range = req.headers["range"];
    if (!limit && typeof range === "string" && range.includes("-")) {
      const [from, to] = range.split("-").map(Number);
      if (!Number.isNaN(from) && !Number.isNaN(to)) {
        offset = from;
        limit = to - from + 1;
      }
    }

    const sql = `SELECT ${selectList(name, columns)} FROM \`${name}\` ${where.sql} ${order}` +
      (limit ? ` LIMIT ${Number(limit)} OFFSET ${Number(offset)}` : "");
    const rows = await query(sql, where.params);
    await attachEmbeds(req, name, rows, embeds);
    stripHidden(rows, hidden);

    let count = null;
    if (preferences(req).countExact) {
      const c = await query(`SELECT COUNT(*) AS n FROM \`${name}\` ${where.sql}`, where.params);
      count = Number(c[0].n);
    }
    return respond(req, res, rows, { count });
  } catch (e) {
    return next(e);
  }
}

export async function create(req, res, next) {
  try {
    const name = req.params.table;
    const meta = table(name);
    if (meta.isView) throw badRequest(`"${name}" is a view and cannot be written to`, "42809");
    await authorizeTable(req, name, actionFor("POST"));
    const prefs = preferences(req);
    const body = Array.isArray(req.body) ? req.body : [req.body];
    if (body.length === 0) return respond(req, res, []);

    const pk = meta.pk[0];
    const inserted = [];
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      for (const original of body) {
        const row = withGeneratedId(name, original);
        const cols = Object.keys(row).filter((c) => hasColumn(name, c) && row[c] !== undefined);
        const values = cols.map((c) => normalizeValue(name, c, row[c]));
        const verb = prefs.ignoreDuplicates ? "INSERT IGNORE" : "INSERT";
        const sql =
          `${verb} INTO \`${name}\` (${cols.map((c) => `\`${c}\``).join(",")}) ` +
          `VALUES (${cols.map(() => "?").join(",")})` +
          (prefs.merge
            ? ` ON DUPLICATE KEY UPDATE ${cols
                .filter((c) => c !== pk)
                .map((c) => `\`${c}\`=VALUES(\`${c}\`)`)
                .join(",")}`
            : "");
        await conn.execute(sql, values);
        if (pk && row[pk] !== undefined) inserted.push(row[pk]);
        else {
          const [r] = await conn.query("SELECT LAST_INSERT_ID() AS id");
          if (r[0]?.id) inserted.push(r[0].id);
        }
      }
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    if (!prefs.representation) return res.status(201).end();
    const parsedSel = parseSelect(name, req.query.select);
    const embeds = parsedSel.embeds;
    const { columns, hidden } = withEmbedKeys(name, parsedSel.columns, embeds);
    const rows = pk && inserted.length
      ? await query(
          `SELECT ${selectList(name, columns)} FROM \`${name}\` WHERE \`${pk}\` IN (${inserted
            .map(() => "?")
            .join(",")})`,
          inserted,
        )
      : [];
    await attachEmbeds(req, name, rows, embeds);
    stripHidden(rows, hidden);
    return respond(req, res, rows, { status: 201 });
  } catch (e) {
    return next(e);
  }
}

export async function update(req, res, next) {
  try {
    const name = req.params.table;
    const meta = table(name);
    if (meta.isView) throw badRequest(`"${name}" is a view and cannot be written to`, "42809");
    await authorizeTable(req, name, actionFor("PATCH"));
    const where = buildWhere(name, req.query);
    if (!where.sql) throw badRequest("An update requires at least one filter", "21000");

    const patch = req.body || {};
    const cols = Object.keys(patch).filter((c) => hasColumn(name, c) && patch[c] !== undefined);
    if (cols.length === 0) throw badRequest("No updatable columns in the request body");

    const pk = meta.pk[0];
    let ids = [];
    if (pk) {
      ids = (await query(`SELECT \`${pk}\` AS id FROM \`${name}\` ${where.sql}`, where.params)).map((r) => r.id);
    }
    await query(
      `UPDATE \`${name}\` SET ${cols.map((c) => `\`${c}\`=?`).join(",")} ${where.sql}`,
      [...cols.map((c) => normalizeValue(name, c, patch[c])), ...where.params],
    );

    if (!preferences(req).representation) return res.status(204).end();
    const parsedSel = parseSelect(name, req.query.select);
    const embeds = parsedSel.embeds;
    const { columns, hidden } = withEmbedKeys(name, parsedSel.columns, embeds);
    const rows = ids.length
      ? await query(
          `SELECT ${selectList(name, columns)} FROM \`${name}\` WHERE \`${pk}\` IN (${ids.map(() => "?").join(",")})`,
          ids,
        )
      : [];
    await attachEmbeds(req, name, rows, embeds);
    stripHidden(rows, hidden);
    return respond(req, res, rows);
  } catch (e) {
    return next(e);
  }
}

export async function remove(req, res, next) {
  try {
    const name = req.params.table;
    const meta = table(name);
    if (meta.isView) throw badRequest(`"${name}" is a view and cannot be written to`, "42809");
    await authorizeTable(req, name, actionFor("DELETE"));
    const where = buildWhere(name, req.query);
    if (!where.sql) throw badRequest("A delete requires at least one filter", "21000");

    const prefs = preferences(req);
    const parsedSel = parseSelect(name, req.query.select);
    const embeds = parsedSel.embeds;
    const { columns, hidden } = withEmbedKeys(name, parsedSel.columns, embeds);
    let rows = [];
    if (prefs.representation) {
      rows = await query(`SELECT ${selectList(name, columns)} FROM \`${name}\` ${where.sql}`, where.params);
      await attachEmbeds(req, name, rows, embeds);
      stripHidden(rows, hidden);
    }
    await query(`DELETE FROM \`${name}\` ${where.sql}`, where.params);
    if (!prefs.representation) return res.status(204).end();
    return respond(req, res, rows);
  } catch (e) {
    return next(e);
  }
}
