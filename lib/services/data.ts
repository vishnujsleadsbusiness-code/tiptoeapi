import { COLLECTIONS, isCollection, type Collection } from "../collections";
import { db, type Doc } from "../db";
import { ApiError } from "../http";

const newestFirst = (a: Doc, b: Doc) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""));

/** The activity log and notifications can grow forever; the panel only needs the latest ones. */
const LIMITS: Partial<Record<Collection, number>> = { activities: 100, notifications: 100 };

export async function listSorted(col: Collection, limit?: number) {
  const items = (await db().list(col)).sort(newestFirst);
  return limit ? items.slice(0, limit) : items;
}

/** Everything the admin panel shows, in one request. */
export async function bootstrap() {
  const lists = await Promise.all(COLLECTIONS.map((c) => listSorted(c, LIMITS[c])));
  const [settings, content] = await Promise.all([db().getMeta("settings"), db().getMeta("content")]);
  return {
    database: db().kind,
    collections: Object.fromEntries(COLLECTIONS.map((c, i) => [c, lists[i]])) as Record<Collection, Doc[]>,
    settings,
    content,
  };
}

/** Changes some fields of one record; `unset` clears optional fields. Returns the saved record. */
export async function patchDoc(col: Collection, id: string, set: Record<string, unknown>, unset: string[] = []) {
  return db().transaction(async (tx) => {
    const current = await tx.get(col, id);
    if (!current) throw new ApiError(404, "This record no longer exists. Refresh the page.");
    const next: Doc = { ...current, ...set, id };
    for (const k of unset) if (k !== "id") delete next[k];
    if ("updatedAt" in current) next.updatedAt = new Date().toISOString();
    await tx.set(col, next);
    return next;
  });
}

/* ---------------- Backup, restore and reset ---------------- */

export async function exportAll() {
  const lists = await Promise.all(COLLECTIONS.map((c) => listSorted(c)));
  const [settings, content] = await Promise.all([db().getMeta("settings"), db().getMeta("content")]);
  return {
    app: "tiptoe-admin",
    format: 2,
    exportedAt: new Date().toISOString(),
    database: db().kind,
    collections: Object.fromEntries(COLLECTIONS.map((c, i) => [c, lists[i]])),
    settings,
    content,
  };
}

interface ImportFile {
  app?: string;
  /** Backups made by this API. */
  collections?: Record<string, unknown>;
  settings?: unknown;
  content?: unknown;
  /** Older backups made by the admin panel when data lived in the browser ("tiptoe:products": { state: { items } }). */
  data?: Record<string, unknown>;
}

function readBackup(file: ImportFile) {
  if (file.app !== "tiptoe-admin") throw new ApiError(400, "This file is not a TIPTOE backup.");
  const lists = new Map<Collection, Doc[]>();
  let settings: unknown;
  let content: unknown;
  const valid = (v: unknown): Doc[] =>
    Array.isArray(v) ? v.filter((d): d is Doc => !!d && typeof d === "object" && typeof (d as Doc).id === "string") : [];

  if (file.collections) {
    for (const [k, v] of Object.entries(file.collections)) if (isCollection(k)) lists.set(k, valid(v));
    settings = file.settings;
    content = file.content;
  } else if (file.data) {
    for (const [key, raw] of Object.entries(file.data)) {
      const name = key.replace(/^tiptoe:/, "");
      const state = (raw as { state?: Record<string, unknown> } | null)?.state;
      if (!state) continue;
      if (isCollection(name)) lists.set(name, valid(state.items));
      if (name === "settings") settings = state.settings;
      if (name === "content") content = state.content;
    }
  } else {
    throw new ApiError(400, "This backup has no data in it.");
  }
  return { lists, settings, content };
}

/**
 * Restores a backup. `replace` empties each data set in the file first; `merge` only adds and
 * updates records (used to move data saved in a browser into the database).
 */
export async function importAll(file: ImportFile, mode: "replace" | "merge") {
  const { lists, settings, content } = readBackup(file);
  const counts: Record<string, number> = {};
  for (const [col, docs] of lists) {
    if (mode === "replace") await db().clear(col);
    await db().putMany(col, docs);
    counts[col] = docs.length;
  }
  if (settings && typeof settings === "object") {
    const { theme: _theme, ...rest } = settings as Record<string, unknown>; // theme stays per device
    void _theme;
    await db().setMeta("settings", rest);
  }
  if (content && typeof content === "object") await db().setMeta("content", content);
  if (mode === "replace" && lists.has("orders")) await db().setMeta("counters", null);
  return { counts };
}

/** Empties every data set (products, orders, customers…) and the settings. The sign-in account is kept. */
export async function resetAll() {
  for (const c of COLLECTIONS) await db().clear(c);
  await db().setMeta("settings", null);
  await db().setMeta("content", null);
  await db().setMeta("counters", null);
}
