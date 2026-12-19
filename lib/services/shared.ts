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

/** True when stock is tracked only as a total (no size-wise or colour-wise stock counts). */
export function isTotalOnlyStock(p: Product) {
  const hasSizeCounts = p.sizes.some((s) => (p.sizeStock[s] ?? 0) > 0);
  const hasColorCounts = p.colors.some((c) => (p.colorStock[c.name] ?? 0) > 0);
  const hasVariantCounts = p.variantStock
    ? Object.values(p.variantStock).some((row) => Object.values(row).some((q) => q > 0))
    : false;
  return !hasSizeCounts && !hasColorCounts && !hasVariantCounts;
}

/** Size totals, colour totals and total stock worked out from the size + colour counts. */
export function rollUp(
  vs: Record<string, Record<string, number>>,
  sizes: string[],
  colors: string[],
  directSizeStock?: Record<string, number>,
) {
  const sizeStock: Record<string, number> = {};
  const colorStock: Record<string, number> = Object.fromEntries(colors.map((c) => [c, 0]));
  for (const s of sizes) {
    const entries = Object.entries(vs[s] ?? {});
    if (entries.length > 0) {
      let total = 0;
      for (const [c, q] of entries) {
        total += q;
        colorStock[c] = (colorStock[c] ?? 0) + q;
      }
      sizeStock[s] = total;
    } else {
      sizeStock[s] = directSizeStock?.[s] ?? 0;
    }
  }
  return { sizeStock, colorStock, stock: Object.values(sizeStock).reduce((a, b) => a + b, 0) };
}

/**
 * Changes one stock count of a product (in memory) and writes the stock history line.
 * Supports total-only stock (variantKind "total"), size-only, colour-only, and size + colour (variantStock).
 */
export function applyStock(
  changes: ChangeSet,
  product: Product,
  a: { variantKind: "total" | "size" | "color"; variantKey: string; color?: string; type: StockAdjustmentType; quantity: number; reason: string; by: string; at: string },
) {
  if (a.variantKind === "total") {
    const before = product.stock ?? 0;
    const after = a.type === "add" ? before + a.quantity : a.type === "remove" ? Math.max(0, before - a.quantity) : a.quantity;
    const next: Product = { ...product, stock: after };
    if ("updatedAt" in product) next.updatedAt = a.at;
    changes.put("stock-history", {
      id: uid("stk_"),
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      variant: "Total stock",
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

  if (!a.variantKey) throw new ApiError(400, `Choose a ${a.variantKind} for ${product.name}`);

  if (product.variantStock) {
    if (a.variantKind !== "size") throw new ApiError(400, `Choose a size and colour for ${product.name}`);
    const size = a.variantKey;
    if (!product.sizes.includes(size)) throw new ApiError(400, `${product.name} has no size ${size}`);
    const row = product.variantStock[size] ?? {};
    const rowColors = Object.keys(row);
    // Size without colour breakdown: adjust its direct sizeStock count.
    if (rowColors.length === 0) {
      const before = product.sizeStock[size] ?? 0;
      const after = a.type === "add" ? before + a.quantity : a.type === "remove" ? Math.max(0, before - a.quantity) : a.quantity;
      const directSizeStock = { ...product.sizeStock, [size]: after };
      const totals = rollUp(product.variantStock, product.sizes, product.colors.map((c) => c.name), directSizeStock);
      const next: Product = { ...product, ...totals };
      if ("updatedAt" in product) next.updatedAt = a.at;
      changes.put("stock-history", {
        id: uid("stk_"),
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        variant: `Size ${size}`,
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
    const only = rowColors.length === 1 ? rowColors[0] : undefined;
    const color = a.color || only;
    if (!color) throw new ApiError(400, `Choose a colour for size ${size} of ${product.name}`);
    if (!product.colors.some((c) => c.name === color)) throw new ApiError(400, `${product.name} has no colour ${color}`);
    const before = row[color] ?? 0;
    const after = a.type === "add" ? before + a.quantity : a.type === "remove" ? Math.max(0, before - a.quantity) : a.quantity;
    const variantStock = { ...product.variantStock, [size]: { ...row, [color]: after } };
    const totals = rollUp(variantStock, product.sizes, product.colors.map((c) => c.name), product.sizeStock);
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
      : product.sizes.length === 0
        ? { ...product, colorStock: map, stock: Object.values(map).reduce((x, y) => x + y, 0) }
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
