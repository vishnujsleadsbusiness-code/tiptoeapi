import type { Collection } from "../collections";
import type { Doc, Tx } from "../db";
import type { Activity, ActivityType, AppNotification, Product, StockAdjustmentType, StockHistoryEntry } from "../types";

export function uid(prefix = "") {
  const rand = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36).slice(-4);
  return `${prefix}${time}${rand}`;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Same money format as the admin panel's default (₹, Indian grouping, no decimals). */
export function money(value: number) {
  const safe = Number.isFinite(value) ? value : 0;
  return `₹${safe.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

/**
 * Records written by one action, grouped by data set. They are saved together at the end of the
 * transaction and sent back to the admin panel, which puts them straight into its lists.
 */
export class ChangeSet {
  private map = new Map<Collection, Map<string, Doc>>();

  put<T extends { id: string }>(col: Collection, doc: T) {
    if (!this.map.has(col)) this.map.set(col, new Map());
    this.map.get(col)!.set(doc.id, doc as unknown as Doc);
    return doc;
  }

  /** Activity log is no longer saved in the database (the record is made but not stored). */
  activity(type: ActivityType, message: string, at: string) {
    const a: Activity = { id: uid("act_"), type, message, createdAt: at };
    // return this.put("activities", a);
    return a;
  }

  notify(n: Omit<AppNotification, "id" | "read" | "createdAt">, at: string) {
    const doc: AppNotification = { ...n, id: uid("ntf_"), read: false, createdAt: at };
    return this.put("notifications", doc);
  }

  async save(tx: Tx) {
    for (const [col, docs] of this.map) for (const d of docs.values()) await tx.set(col, d);
  }

  toJSON(): Partial<Record<Collection, Doc[]>> {
    const out: Partial<Record<Collection, Doc[]>> = {};
    for (const [col, docs] of this.map) out[col] = [...docs.values()];
    return out;
  }
}

/** Changes one size or colour count of a product (in memory) and writes the stock history line. */
export function applyStock(
  changes: ChangeSet,
  product: Product,
  a: { variantKind: "size" | "color"; variantKey: string; type: StockAdjustmentType; quantity: number; reason: string; by: string; at: string },
) {
  const map = { ...(a.variantKind === "size" ? product.sizeStock : product.colorStock) };
  const before = map[a.variantKey] ?? 0;
  const after = a.type === "add" ? before + a.quantity : a.type === "remove" ? Math.max(0, before - a.quantity) : a.quantity;
  map[a.variantKey] = after;

  const next: Product =
    a.variantKind === "size"
      ? { ...product, sizeStock: map, stock: Object.values(map).reduce((x, y) => x + y, 0) }
      : { ...product, colorStock: map };
  if ("updatedAt" in product) next.updatedAt = a.at;

  const entry: StockHistoryEntry = {
    id: uid("stk_"),
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    variant: `${a.variantKind === "size" ? "Size" : "Color"} ${a.variantKey}`,
    type: a.type,
    quantity: a.quantity,
    before,
    after,
    reason: a.reason,
    by: a.by,
    createdAt: a.at,
  };
  changes.put("stock-history", entry);
  return { product: next, before, after };
}

export function lowStockNotice(changes: ChangeSet, p: Product, at: string, suffix = "") {
  if (p.stock > p.lowStockThreshold) return;
  changes.notify(
    {
      title: p.stock === 0 ? "Out of stock" : "Low stock alert",
      message: `${p.name} has ${p.stock} units left${suffix}`,
      type: p.stock === 0 ? "danger" : "warning",
      href: `/inventory?product=${p.id}`,
    },
    at,
  );
}
