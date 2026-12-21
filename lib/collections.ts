/**
 * Every data set the admin panel keeps. The names match the admin panel's store keys,
 * so `/api/data/products` is the products list, `/api/data/stock-history` the stock log, and so on.
 * In Firestore each one is a collection; in MySQL each one is a table (dashes become underscores).
 */
export const COLLECTIONS = [
  "products",
  "categories",
  "brands",
  "orders",
  "expenses",
  "customers",
  "coupons",
  "banners",
  "reviews",
  "stock-history",
  "activities",
  "notifications",
] as const;

export type Collection = (typeof COLLECTIONS)[number];

export function isCollection(name: string): name is Collection {
  return (COLLECTIONS as readonly string[]).includes(name);
}

/** Single documents that are not lists: store settings, website content, the admin account, counters. */
export const META_KEYS = ["settings", "content", "admin", "admin-reset", "counters"] as const;
export type MetaKey = (typeof META_KEYS)[number];

/** Ids are made by the admin panel (e.g. "prd_k3x9a1") or by the API. */
export const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
