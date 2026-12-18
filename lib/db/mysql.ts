import mysql, { type Pool, type PoolConnection, type RowDataPacket } from "mysql2/promise";
import type { Collection, MetaKey } from "../collections";
import { env } from "../env";
import { META_TABLE, columnFor, schemaStatements, tableName } from "./mysqlSchema";
import type { Database, Doc, Tx } from "./types";

type Conn = Pool | PoolConnection;

interface Holder {
  pool?: Pool;
  ready?: Promise<void>;
}
const holder = (globalThis as unknown as { __tiptoeMysql?: Holder }).__tiptoeMysql ?? {};
(globalThis as unknown as { __tiptoeMysql?: Holder }).__tiptoeMysql = holder;

function poolOptions(url: string) {
  return { uri: url, connectionLimit: 10, charset: "utf8mb4", timezone: "Z", supportBigNumbers: true } as const;
}

/** Creates the database named in MYSQL_DATABASE_URL if it does not exist yet. */
async function createDatabaseIfMissing(url: string) {
  const u = new URL(url);
  const name = decodeURIComponent(u.pathname.replace(/^\//, ""));
  if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error("MYSQL_DATABASE_URL must end with a database name made of letters, numbers or _");
  u.pathname = "/";
  const conn = await mysql.createConnection({ uri: u.toString(), charset: "utf8mb4" });
  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await conn.end();
  }
}

async function pool(): Promise<Pool> {
  if (!env.mysqlUrl) throw new Error("MySQL is selected (FIREBASE_DATABASE=false) but MYSQL_DATABASE_URL is missing.");
  if (!holder.ready) {
    holder.ready = (async () => {
      try {
        await createDatabaseIfMissing(env.mysqlUrl);
      } catch (e) {
        // No rights to create databases is fine when it already exists; the next step tells.
        if (process.env.NODE_ENV !== "test") console.warn("[tiptoeapi] could not check the database:", (e as Error).message);
      }
      holder.pool = mysql.createPool(poolOptions(env.mysqlUrl));
      for (const sql of schemaStatements()) await holder.pool.query(sql);
    })().catch((e) => {
      holder.ready = undefined; // try again on the next request
      throw e;
    });
  }
  await holder.ready;
  return holder.pool!;
}

/** JSON comes back parsed from MySQL, and as text from MariaDB. */
const parse = <T>(v: unknown): T => (typeof v === "string" ? JSON.parse(v) : v) as T;
const SAFE_FIELD = /^[A-Za-z0-9_]+$/;

async function selectOne<T extends { id: string }>(c: Conn, col: Collection, id: string, lock: boolean) {
  const [rows] = await c.query<RowDataPacket[]>(
    `SELECT \`data\` FROM \`${tableName(col)}\` WHERE \`id\` = ?${lock ? " FOR UPDATE" : ""}`,
    [id],
  );
  return rows.length ? parse<T>(rows[0]!.data) : null;
}

async function upsert(c: Conn, col: Collection, docs: Doc[]) {
  if (!docs.length) return;
  const values = docs.map((d) => [d.id, JSON.stringify(d)]);
  await c.query(
    `INSERT INTO \`${tableName(col)}\` (\`id\`, \`data\`) VALUES ? ON DUPLICATE KEY UPDATE \`data\` = VALUES(\`data\`)`,
    [values],
  );
}

async function readMeta<T>(c: Conn, key: MetaKey, lock: boolean) {
  const [rows] = await c.query<RowDataPacket[]>(
    `SELECT \`value\` FROM \`${META_TABLE}\` WHERE \`key\` = ?${lock ? " FOR UPDATE" : ""}`,
    [key],
  );
  return rows.length && rows[0]!.value !== null ? parse<T>(rows[0]!.value) : null;
}

async function writeMeta(c: Conn, key: MetaKey, value: unknown) {
  await c.query(
    `INSERT INTO \`${META_TABLE}\` (\`key\`, \`value\`) VALUES (?, ?) ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`)`,
    [key, JSON.stringify(value ?? null)],
  );
}

class MysqlTx implements Tx {
  constructor(private c: PoolConnection) {}

  get<T extends { id: string }>(col: Collection, id: string) {
    return selectOne<T>(this.c, col, id, true);
  }

  async find<T extends { id: string }>(col: Collection, field: string, value: string) {
    if (!SAFE_FIELD.test(field)) throw new Error("Bad field name");
    const column = columnFor(col, field);
    const where = column ? `\`${column}\` = ?` : `JSON_UNQUOTE(JSON_EXTRACT(\`data\`, '$.${field}')) = ?`;
    const [rows] = await this.c.query<RowDataPacket[]>(`SELECT \`data\` FROM \`${tableName(col)}\` WHERE ${where} FOR UPDATE`, [value]);
    return rows.map((r) => parse<T>(r.data));
  }

  getMeta<T>(key: MetaKey) {
    return readMeta<T>(this.c, key, true);
  }

  set(col: Collection, doc: Doc) {
    return upsert(this.c, col, [doc]);
  }

  async remove(col: Collection, id: string) {
    await this.c.query(`DELETE FROM \`${tableName(col)}\` WHERE \`id\` = ?`, [id]);
  }

  setMeta(key: MetaKey, value: unknown) {
    return writeMeta(this.c, key, value);
  }
}

const BATCH = 200;
const MAX_BATCH_BYTES = 4 * 1024 * 1024;

export function createMysqlDatabase(): Database {
  return {
    kind: "mysql",

    async ping() {
      await (await pool()).query("SELECT 1");
    },

    async list<T extends { id: string }>(col: Collection) {
      const [rows] = await (await pool()).query<RowDataPacket[]>(
        `SELECT \`data\` FROM \`${tableName(col)}\` ORDER BY \`created_at\` DESC`,
      );
      return rows.map((r) => parse<T>(r.data));
    },

    async get<T extends { id: string }>(col: Collection, id: string) {
      return selectOne<T>(await pool(), col, id, false);
    },

    async put(col: Collection, doc: Doc) {
      await upsert(await pool(), col, [doc]);
    },

    async putMany(col: Collection, docs: Doc[]) {
      const p = await pool();
      // Small groups keep each statement well under MySQL's packet limit, even with photos.
      let group: Doc[] = [];
      let bytes = 0;
      for (const d of docs) {
        const size = JSON.stringify(d).length;
        if (group.length && (group.length >= BATCH || bytes + size > MAX_BATCH_BYTES)) {
          await upsert(p, col, group);
          group = [];
          bytes = 0;
        }
        group.push(d);
        bytes += size;
      }
      await upsert(p, col, group);
    },

    async remove(col: Collection, ids: string[]) {
      if (!ids.length) return 0;
      const [res] = await (await pool()).query(`DELETE FROM \`${tableName(col)}\` WHERE \`id\` IN (?)`, [ids]);
      return (res as { affectedRows: number }).affectedRows;
    },

    async clear(col: Collection) {
      await (await pool()).query(`DELETE FROM \`${tableName(col)}\``);
    },

    async getMeta<T>(key: MetaKey) {
      return readMeta<T>(await pool(), key, false);
    },

    async setMeta(key: MetaKey, value: unknown) {
      await writeMeta(await pool(), key, value);
    },

    async transaction<T>(fn: (tx: Tx) => Promise<T>) {
      const p = await pool();
      for (let attempt = 1; ; attempt++) {
        const c = await p.getConnection();
        try {
          await c.beginTransaction();
          const result = await fn(new MysqlTx(c));
          await c.commit();
          return result;
        } catch (e) {
          await c.rollback().catch(() => {});
          const code = (e as { code?: string }).code;
          // Two sales touching the same product at once: MySQL cancels one; run it again.
          if ((code === "ER_LOCK_DEADLOCK" || code === "ER_LOCK_WAIT_TIMEOUT") && attempt < 3) continue;
          throw e;
        } finally {
          c.release();
        }
      }
    },
  };
}
