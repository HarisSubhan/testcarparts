/**
 * Migration / seed runner.
 *
 *   node scripts/migrate.js            run pending migrations
 *   node scripts/migrate.js --seed     run migrations, then the seed files
 *   node scripts/migrate.js --demo     run migrations, then optional demo data
 *   node scripts/migrate.js --fresh    DROP the database, then migrate
 *
 * Applied files are recorded in `schema_migrations`, so re-running is safe.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import { config } from "../src/config/env.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..", "database");
const args = new Set(process.argv.slice(2));
const fresh = args.has("--fresh");
const withSeed = args.has("--seed");
const withDemo = args.has("--demo");

/** Splits a script into statements, honouring `DELIMITER $$` blocks. */
function splitStatements(sql) {
  const statements = [];
  let delimiter = ";";
  let buffer = "";
  for (const rawLine of sql.split(/\r?\n/)) {
    const line = rawLine;
    const trimmed = line.trim();
    if (/^DELIMITER\s+/i.test(trimmed)) {
      if (buffer.trim()) statements.push(buffer.trim());
      buffer = "";
      delimiter = trimmed.split(/\s+/)[1];
      continue;
    }
    if (trimmed.startsWith("--") || trimmed === "") {
      buffer += line + "\n";
      continue;
    }
    buffer += line + "\n";
    if (trimmed.endsWith(delimiter)) {
      const stmt = buffer.trim().slice(0, -delimiter.length).trim();
      if (stmt) statements.push(stmt);
      buffer = "";
    }
  }
  if (buffer.trim()) statements.push(buffer.trim());
  return statements.filter((s) => s.replace(/--.*$/gm, "").trim().length > 0);
}

function filesIn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

async function serverConnection() {
  return mysql.createConnection({
    socketPath: config.db.socketPath,
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: false,
  });
}

async function run(conn, dir, file, track) {
  const sql = fs.readFileSync(path.join(dir, file), "utf8");
  for (const statement of splitStatements(sql)) {
    try {
      await conn.query(statement);
    } catch (e) {
      console.error(`\n✗ ${file}\n${statement.slice(0, 300)}\n`);
      throw e;
    }
  }
  if (track) {
    await conn.query("INSERT IGNORE INTO schema_migrations (filename) VALUES (?)", [file]);
  }
  console.log(`  ✓ ${file}`);
}

const admin = await serverConnection();
if (fresh) {
  console.log(`Dropping database ${config.db.database} …`);
  await admin.query(`DROP DATABASE IF EXISTS \`${config.db.database}\``);
}
await admin.query(
  `CREATE DATABASE IF NOT EXISTS \`${config.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
);
await admin.end();

const conn = await mysql.createConnection({
  socketPath: config.db.socketPath,
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  multipleStatements: false,
});

await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
  filename VARCHAR(191) PRIMARY KEY,
  applied_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

const [applied] = await conn.query("SELECT filename FROM schema_migrations");
const done = new Set(applied.map((r) => r.filename));

console.log("Migrations:");
let ran = 0;
for (const file of filesIn(path.join(root, "migrations"))) {
  if (file.includes("000_create_database")) continue; // handled above
  if (done.has(file)) continue;
  await run(conn, path.join(root, "migrations"), file, true);
  ran += 1;
}
if (ran === 0) console.log("  (nothing to do — database is up to date)");

if (withSeed) {
  console.log("Seeds:");
  for (const file of filesIn(path.join(root, "seeds"))) {
    const key = `seed:${file}`;
    if (done.has(key)) {
      console.log(`  · ${file} (already applied)`);
      continue;
    }
    await run(conn, path.join(root, "seeds"), file, false);
    await conn.query("INSERT IGNORE INTO schema_migrations (filename) VALUES (?)", [key]);
  }
}

if (withDemo) {
  console.log("Demo data:");
  for (const file of filesIn(path.join(root, "demo"))) {
    const key=`demo:${file}`; if(done.has(key)) continue; await run(conn,path.join(root,"demo"),file,false); await conn.query("INSERT IGNORE INTO schema_migrations (filename) VALUES (?)",[key]);
  }
}
await conn.end();
console.log("Done.");
