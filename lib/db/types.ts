import type { Collection, MetaKey } from "../collections";

/** One stored record. Every record has a string id; the rest is the entity's own fields. */
export type Doc = { id: string } & Record<string, unknown>;

/**
 * Work done inside one transaction. Both databases follow the same rule:
 * do every read first, then the writes. If anything throws, nothing is saved.
 */
export interface Tx {
  get<T extends { id: string } = Doc>(col: Collection, id: string): Promise<T | null>;
  /** Records whose `field` equals `value` (e.g. orders of one customer). */
  find<T extends { id: string } = Doc>(col: Collection, field: string, value: string): Promise<T[]>;
  getMeta<T>(key: MetaKey): Promise<T | null>;
  set(col: Collection, doc: Doc): Promise<void>;
  remove(col: Collection, id: string): Promise<void>;
  setMeta(key: MetaKey, value: unknown): Promise<void>;
}

export interface Database {
  readonly kind: "firebase" | "mysql";
  /** Checks the connection (and, for MySQL, creates missing tables). */
  ping(): Promise<void>;
  list<T extends { id: string } = Doc>(col: Collection): Promise<T[]>;
  get<T extends { id: string } = Doc>(col: Collection, id: string): Promise<T | null>;
  /** Insert or replace a whole record. */
  put(col: Collection, doc: Doc): Promise<void>;
  /** Insert or replace many records in batches (used by import and migration). */
  putMany(col: Collection, docs: Doc[]): Promise<void>;
  remove(col: Collection, ids: string[]): Promise<number>;
  clear(col: Collection): Promise<void>;
  getMeta<T>(key: MetaKey): Promise<T | null>;
  setMeta(key: MetaKey, value: unknown): Promise<void>;
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}
