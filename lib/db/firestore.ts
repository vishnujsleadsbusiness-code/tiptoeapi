import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore, type Transaction } from "firebase-admin/firestore";
import type { Collection, MetaKey } from "../collections";
import { env } from "../env";
import type { Database, Doc, Tx } from "./types";

/** Single documents (settings, content, admin account, counters) live in this collection. */
const META = "_meta";

function connect(): Firestore {
  const g = globalThis as unknown as { __tiptoeFirestore?: Firestore };
  if (g.__tiptoeFirestore) return g.__tiptoeFirestore;

  const { projectId, clientEmail, privateKey, databaseId } = env.firebase;
  let app: App;
  if (getApps().length) {
    app = getApps()[0]!;
  } else if (process.env.FIRESTORE_EMULATOR_HOST) {
    // Local emulator: no service-account key needed.
    app = initializeApp({ projectId: projectId || "tiptoe-dev" });
  } else {
    if (!projectId || !clientEmail || !privateKey) {
      throw new Error("Firebase is selected (FIREBASE_DATABASE=true) but FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL or FIREBASE_PRIVATE_KEY is missing.");
    }
    app = initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), projectId });
  }
  const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  // Optional fields left out by the admin panel are simply not stored.
  db.settings({ ignoreUndefinedProperties: true });
  g.__tiptoeFirestore = db;
  return db;
}

/** Firestore only accepts plain JSON-like data; this also drops `undefined` inside arrays. */
const clean = (doc: unknown) => JSON.parse(JSON.stringify(doc)) as Record<string, unknown>;

class FirestoreTx implements Tx {
  constructor(
    private db: Firestore,
    private t: Transaction,
  ) {}

  async get<T extends { id: string }>(col: Collection, id: string) {
    const snap = await this.t.get(this.db.collection(col).doc(id));
    return snap.exists ? (snap.data() as T) : null;
  }

  async find<T extends { id: string }>(col: Collection, field: string, value: string) {
    const snap = await this.t.get(this.db.collection(col).where(field, "==", value));
    return snap.docs.map((d) => d.data() as T);
  }

  async getMeta<T>(key: MetaKey) {
    const snap = await this.t.get(this.db.collection(META).doc(key));
    return snap.exists ? ((snap.data() as { value: T }).value ?? null) : null;
  }

  async set(col: Collection, doc: Doc) {
    this.t.set(this.db.collection(col).doc(doc.id), clean(doc));
  }

  async remove(col: Collection, id: string) {
    this.t.delete(this.db.collection(col).doc(id));
  }

  async setMeta(key: MetaKey, value: unknown) {
    this.t.set(this.db.collection(META).doc(key), { value: clean({ v: value }).v });
  }
}

export function createFirestoreDatabase(): Database {
  const db = () => connect();
  return {
    kind: "firebase",

    async ping() {
      await db().collection(META).limit(1).get();
    },

    async list<T extends { id: string }>(col: Collection) {
      const snap = await db().collection(col).get();
      return snap.docs.map((d) => d.data() as T);
    },

    async get<T extends { id: string }>(col: Collection, id: string) {
      const snap = await db().collection(col).doc(id).get();
      return snap.exists ? (snap.data() as T) : null;
    },

    async put(col: Collection, doc: Doc) {
      await db().collection(col).doc(doc.id).set(clean(doc));
    },

    async putMany(col: Collection, docs: Doc[]) {
      const writer = db().bulkWriter();
      for (const d of docs) void writer.set(db().collection(col).doc(d.id), clean(d));
      await writer.close();
    },

    async remove(col: Collection, ids: string[]) {
      const writer = db().bulkWriter();
      for (const id of ids) void writer.delete(db().collection(col).doc(id));
      await writer.close();
      return ids.length;
    },

    async clear(col: Collection) {
      await db().recursiveDelete(db().collection(col));
    },

    async getMeta<T>(key: MetaKey) {
      const snap = await db().collection(META).doc(key).get();
      return snap.exists ? ((snap.data() as { value: T }).value ?? null) : null;
    },

    async setMeta(key: MetaKey, value: unknown) {
      await db().collection(META).doc(key).set({ value: clean({ v: value }).v });
    },

    transaction<T>(fn: (tx: Tx) => Promise<T>) {
      const fs = db();
      return fs.runTransaction((t) => fn(new FirestoreTx(fs, t)));
    },
  };
}
