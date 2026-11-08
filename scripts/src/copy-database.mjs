// Copy every table of one PostgreSQL database into another (same schema).
//
//   node --env-file=.env scripts/src/copy-database.mjs
//
// Reads SOURCE_DATABASE_URL (the old Replit database) and DATABASE_URL (the new
// one). The target must already have the tables (run the schema push first).
// Tables are copied in foreign-key order, existing target rows are removed first,
// and identity sequences are moved past the copied ids. Nothing is written to the
// source.

import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../lib/db/package.json"));
const { Client } = require("pg");

const sourceUrl = process.env.SOURCE_DATABASE_URL;
const targetUrl = process.env.DATABASE_URL;
if (!sourceUrl || !targetUrl) {
  console.error("Set SOURCE_DATABASE_URL (old database) and DATABASE_URL (new database) in .env");
  process.exit(1);
}
if (sourceUrl === targetUrl) {
  console.error("Source and target are the same database — nothing to do.");
  process.exit(1);
}

const ssl = (url) => (url.includes("localhost") || url.includes("127.0.0.1") ? undefined : { rejectUnauthorized: false });
const source = new Client({ connectionString: sourceUrl, ssl: ssl(sourceUrl) });
const target = new Client({ connectionString: targetUrl, ssl: ssl(targetUrl) });

const SKIP = new Set(["__drizzle_migrations"]);

async function listTables(client) {
  const { rows } = await client.query(
    `select table_name from information_schema.tables
     where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`,
  );
  return rows.map((r) => r.table_name).filter((t) => !SKIP.has(t));
}

async function foreignKeys(client) {
  const { rows } = await client.query(`
    select tc.table_name as child, ccu.table_name as parent
    from information_schema.table_constraints tc
    join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name
    where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'`);
  return rows.filter((r) => r.child !== r.parent);
}

function topoSort(tables, fks) {
  const deps = new Map(tables.map((t) => [t, new Set()]));
  for (const { child, parent } of fks) if (deps.has(child) && deps.has(parent)) deps.get(child).add(parent);
  const ordered = [];
  const seen = new Set();
  const visit = (t, stack = new Set()) => {
    if (seen.has(t)) return;
    if (stack.has(t)) return; // cycle: insert order no longer matters for it
    stack.add(t);
    for (const p of deps.get(t)) visit(p, stack);
    stack.delete(t);
    seen.add(t);
    ordered.push(t);
  };
  for (const t of tables) visit(t);
  return ordered;
}

async function columnsOf(client, table) {
  const { rows } = await client.query(
    `select column_name, data_type, is_identity, identity_generation, column_default
     from information_schema.columns where table_schema = 'public' and table_name = $1 order by ordinal_position`,
    [table],
  );
  return rows;
}

// node-pg turns a JS array into a Postgres array literal, which a json/jsonb
// column rejects; send JSON columns as text so they are cast back on insert.
function encodeValue(value, dataType) {
  if (value === null || value === undefined) return null;
  if (dataType === "json" || dataType === "jsonb") return JSON.stringify(value);
  return value;
}

const q = (ident) => `"${ident.replace(/"/g, '""')}"`;

async function copyTable(table) {
  const srcCols = (await columnsOf(source, table)).map((c) => c.column_name);
  const tgtColsInfo = await columnsOf(target, table);
  const tgtCols = new Set(tgtColsInfo.map((c) => c.column_name));
  const typeOf = new Map(tgtColsInfo.map((c) => [c.column_name, c.data_type]));
  const cols = srcCols.filter((c) => tgtCols.has(c));
  const missing = srcCols.filter((c) => !tgtCols.has(c));
  if (missing.length) console.log(`   (skipping columns not in target: ${missing.join(", ")})`);

  const { rows } = await source.query(`select ${cols.map(q).join(", ")} from ${q(table)}`);
  await target.query(`delete from ${q(table)}`);
  if (rows.length === 0) return 0;

  const hasIdentity = tgtColsInfo.some((c) => c.is_identity === "YES" && cols.includes(c.column_name));
  const overriding = hasIdentity ? " overriding system value" : "";
  const batch = 200;
  for (let i = 0; i < rows.length; i += batch) {
    const slice = rows.slice(i, i + batch);
    const values = [];
    const placeholders = slice
      .map((row, r) => `(${cols.map((c, k) => { values.push(encodeValue(row[c], typeOf.get(c))); return `$${r * cols.length + k + 1}`; }).join(", ")})`)
      .join(", ");
    await target.query(`insert into ${q(table)} (${cols.map(q).join(", ")})${overriding} values ${placeholders}`, values);
  }

  // Move identity / serial sequences past the highest copied id.
  for (const c of tgtColsInfo) {
    const isSerial = c.is_identity === "YES" || /nextval\(/.test(c.column_default ?? "");
    if (!isSerial || !cols.includes(c.column_name)) continue;
    const { rows: [{ seq }] } = await target.query(`select pg_get_serial_sequence($1, $2) as seq`, [table, c.column_name]);
    if (!seq) continue;
    await target.query(
      `select setval($1, greatest((select coalesce(max(${q(c.column_name)}), 0) from ${q(table)}), 1), (select count(*) > 0 from ${q(table)}))`,
      [seq],
    );
  }
  return rows.length;
}

async function main() {
  await source.connect();
  await target.connect();
  const srcTables = await listTables(source);
  const tgtTables = new Set(await listTables(target));
  const tables = srcTables.filter((t) => tgtTables.has(t));
  const notInTarget = srcTables.filter((t) => !tgtTables.has(t));
  if (notInTarget.length) console.log(`Tables in source but not in target (skipped): ${notInTarget.join(", ")}`);

  const order = topoSort(tables, await foreignKeys(target));
  console.log(`Copying ${order.length} tables…`);
  await target.query("begin");
  // Empty everything first, children before parents, so FK checks pass while re-inserting.
  for (const t of [...order].reverse()) await target.query(`delete from ${q(t)}`);
  let total = 0;
  for (const t of order) {
    const n = await copyTable(t);
    total += n;
    console.log(`   ${t}: ${n} rows`);
  }
  await target.query("commit");
  console.log(`Done. ${total} rows copied.`);
}

main()
  .catch(async (err) => {
    try { await target.query("rollback"); } catch {}
    console.error("Copy failed:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await source.end().catch(() => {});
    await target.end().catch(() => {});
  });
