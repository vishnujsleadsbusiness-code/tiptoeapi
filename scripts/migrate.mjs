/**
 * Copies every record from one database to the other.
 *
 *   node scripts/migrate.mjs firebase mysql     ← the planned move from Firestore to MySQL
 *   node scripts/migrate.mjs mysql firebase     ← the other way, if ever needed
 *
 * Reads the same settings as the API (.env.local, or the environment). The target keeps any
 * records that are not in the source; records with the same id are replaced. Add --dry-run to
 * only count what would be copied.
 *
 * After it finishes, switch FIREBASE_DATABASE in .env.local and restart the API.
 */
import { readFileSync, existsSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import mysql from "mysql2/promise";

/* ---- settings ---- */
for (const file of [".env.local", ".env"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
  }
}

const [from, to] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const dryRun = process.argv.includes("--dry-run");
if (!["firebase", "mysql"].includes(from) || !["firebase", "mysql"].includes(to) || from === to) {
  console.error("Usage: node scripts/migrate.mjs <firebase|mysql> <mysql|firebase> [--dry-run]");
  process.exit(1);
}

const COLLECTIONS = ["products", "categories", "brands", "orders", "expenses", "customers", "coupons", "banners", "reviews", "stock-history", "activities", "notifications"];
const META_KEYS = ["settings", "content", "admin", "counters"];
const table = (c) => c.replace(/-/g, "_");

/* ---- Firestore ---- */
function firestore() {
  const { FIREBASE_PROJECT_ID: projectId, FIREBASE_CLIENT_EMAIL: clientEmail, FIREBASE_DATABASE_ID: databaseId } = process.env;
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
  const app = process.env.FIRESTORE_EMULATOR_HOST
    ? initializeApp({ projectId: projectId || "tiptoe-dev" })
    : initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), projectId });
  const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });
  return {
    async list(col) {
      return (await db.collection(col).get()).docs.map((d) => d.data());
    },
    async putMany(col, docs) {
      const w = db.bulkWriter();
      for (const d of docs) void w.set(db.collection(col).doc(d.id), d);
      await w.close();
    },
    async getMeta(key) {
      const s = await db.collection("_meta").doc(key).get();
      return s.exists ? (s.data().value ?? null) : null;
    },
    async setMeta(key, value) {
      await db.collection("_meta").doc(key).set({ value });
    },
    async close() {},
  };
}

/* ---- MySQL ---- */
async function mysqlDb() {
  const url = process.env.MYSQL_DATABASE_URL;
  if (!url) throw new Error("MYSQL_DATABASE_URL is not set");
  const pool = mysql.createPool({ uri: url, charset: "utf8mb4", connectionLimit: 4 });
  const parse = (v) => (typeof v === "string" ? JSON.parse(v) : v);
  return {
    /** Same tables the API creates on start (sql/schema.sql). */
    async createTables() {
      const sql = readFileSync(new URL("../sql/schema.sql", import.meta.url), "utf8")
        .split(/;\s*\n/)
        .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
        .filter(Boolean);
      for (const statement of sql) await pool.query(statement);
    },
    async list(col) {
      const [rows] = await pool.query(`SELECT \`data\` FROM \`${table(col)}\``);
      return rows.map((r) => parse(r.data));
    },
    async putMany(col, docs) {
      for (const d of docs) {
        await pool.query(
          `INSERT INTO \`${table(col)}\` (\`id\`, \`data\`) VALUES (?, ?) ON DUPLICATE KEY UPDATE \`data\` = VALUES(\`data\`)`,
          [d.id, JSON.stringify(d)],
        );
      }
    },
    async getMeta(key) {
      const [rows] = await pool.query("SELECT `value` FROM `app_meta` WHERE `key` = ?", [key]);
      return rows.length ? parse(rows[0].value) : null;
    },
    async setMeta(key, value) {
      await pool.query("INSERT INTO `app_meta` (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)", [key, JSON.stringify(value)]);
    },
    async close() {
      await pool.end();
    },
  };
}

const open = (kind) => (kind === "firebase" ? firestore() : mysqlDb());

const source = await open(from);
const target = await open(to);
if (to === "mysql" && !dryRun) await target.createTables();
let total = 0;
for (const col of COLLECTIONS) {
  const docs = (await source.list(col)).filter((d) => d && typeof d.id === "string");
  total += docs.length;
  console.log(`${col.padEnd(14)} ${String(docs.length).padStart(6)} record(s)`);
  if (!dryRun && docs.length) await target.putMany(col, docs);
}
for (const key of META_KEYS) {
  const value = await source.getMeta(key);
  if (value === null || value === undefined) continue;
  console.log(`${key.padEnd(14)}   (single document)`);
  if (!dryRun) await target.setMeta(key, value);
}
await source.close();
await target.close();
console.log(dryRun ? `Dry run: ${total} record(s) would be copied.` : `Done: ${total} record(s) copied from ${from} to ${to}.`);
process.exit(0);
