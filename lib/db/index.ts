import { env } from "../env";
import { createFirestoreDatabase } from "./firestore";
import { createMysqlDatabase } from "./mysql";
import type { Database } from "./types";

export type { Database, Doc, Tx } from "./types";

let current: Database | undefined;

/**
 * The one place that picks the database. Everything else in the API calls `db()` and never
 * knows which one it is talking to: FIREBASE_DATABASE=true → Firestore, false → MySQL.
 */
export function db(): Database {
  if (!current) current = env.useFirebase ? createFirestoreDatabase() : createMysqlDatabase();
  return current;
}
