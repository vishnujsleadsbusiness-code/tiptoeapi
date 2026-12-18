import type { Collection } from "../collections";
import type { Doc, Tx } from "../db";
import { ApiError } from "../http";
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

/** Size totals, colour totals and total stock worked out from the size + colour counts. */
export function rollUp(vs: Record<string, Record<string, number>>, sizes: string[], colors: string[]) {
  const sizeStock: Record<string, number> = {};
  const colorStock: Record<string, number> = Object.fromEntries(colors.map((c) => [c, 0]));
  for (const s of sizes) {
    let total = 0;
    for (const [c, q] of Object.entries(vs[s] ?? {})) {
      total += q;
      colorStock[c] = (colorStock[c] ?? 0) + q;
    }
    sizeStock[s] = total;
  }
  return { sizeStock, colorStock, stock: Object.values(sizeStock).reduce((a, b) => a + b, 0) };
}

/**
 * Changes one stock count of a product (in memory) and writes the stock history line.
 * Products with stock per size + colour (variantStock) change one size + colour: variantKind "size",
 * variantKey the size and `color` the colour (may be left out when the size has only one colour).
 * Older products change one size count or one colour count.
 */
export function applyStock(
  changes: ChangeSet,
  product: Product,
  a: { variantKind: "size" | "color"; variantKey: string; color?: string; type: StockAdjustmentType; quantity: number; reason: string; by: string; at: string },
) {
  if (product.variantStock) {
    if (a.variantKind !== "size") throw new ApiError(400, `Choose a size and colour for ${product.name}`);
    const size = a.variantKey;
    if (!product.sizes.includes(size)) throw new ApiError(400, `${product.name} has no size ${size}`);
    const row = product.variantStock[size] ?? {};
    const only = Object.keys(row).length === 1 ? Object.keys(row)[0] : undefined;
    const color = a.color ?? only;
    if (!color) throw new ApiError(400, `Choose a colour for size ${size} of ${product.name}`);
    if (!product.colors.some((c) => c.name === color)) throw new ApiError(400, `${product.name} has no colour ${color}`);
    const before = row[color] ?? 0;
    const after = a.type === "add" ? before + a.quantity : a.type === "remove" ? Math.max(0, before - a.quantity) : a.quantity;
    const variantStock = { ...product.variantStock, [size]: { ...row, [color]: after } };
    const totals = rollUp(variantStock, product.sizes, product.colors.map((c) => c.name));
    const next: Product = { ...product, variantStock, ...totals };
    if ("updatedAt" in product) next.updatedAt = a.at;
    changes.put("stock-history", {
      id: uid("stk_"),
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      variant: `Size ${size} · ${color}`,
      type: a.type,
      quantity: a.quantity,
      before,
      after,
      reason: a.reason,
      by: a.by,
      createdAt: a.at,
    } satisfies StockHistoryEntry);
    return { product: next, before, after };
  }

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
