import { COLLECTIONS, type Collection } from "../collections";

/**
 * MySQL layout: one table per data set. Each row keeps the whole record in a JSON column
 * (`data`), so MySQL and Firestore hold exactly the same shape and moving data between them is a
 * straight copy. Fields that are searched or sorted on are also exposed as real, indexed columns
 * that MySQL fills in by itself from the JSON (generated columns): they can be used in SQL queries
 * and reports, and they can never disagree with the record.
 */

interface Column {
  name: string;
  path: string;
  index?: "index" | "unique";
}

const COLUMNS: Partial<Record<Collection, Column[]>> = {
  products: [
    { name: "sku", path: "sku", index: "index" },
    { name: "name", path: "name" },
    { name: "category_id", path: "categoryId", index: "index" },
    { name: "brand_id", path: "brandId", index: "index" },
  ],
  categories: [{ name: "slug", path: "slug", index: "index" }, { name: "name", path: "name" }],
  brands: [{ name: "slug", path: "slug", index: "index" }, { name: "name", path: "name" }],
  orders: [
    { name: "number", path: "number", index: "unique" },
    { name: "customer_id", path: "customerId", index: "index" },
    { name: "status", path: "status", index: "index" },
    { name: "payment_status", path: "paymentStatus" },
    { name: "channel", path: "channel", index: "index" },
  ],
  expenses: [
    { name: "title", path: "title" },
    { name: "category", path: "category", index: "index" },
    { name: "date", path: "date", index: "index" },
  ],
  customers: [
    { name: "name", path: "name" },
    { name: "phone", path: "phone", index: "index" },
    { name: "email", path: "email", index: "index" },
  ],
  coupons: [{ name: "code", path: "code", index: "index" }],
  banners: [{ name: "title", path: "title" }],
  reviews: [
    { name: "product_id", path: "productId", index: "index" },
    { name: "status", path: "status" },
  ],
  "stock-history": [{ name: "product_id", path: "productId", index: "index" }],
  activities: [{ name: "type", path: "type" }],
  notifications: [{ name: "type", path: "type" }],
};

export const tableName = (col: Collection) => col.replace(/-/g, "_");
export const META_TABLE = "app_meta";

/** Reads one JSON field as text, cut to the column size so an unusually long value never blocks a save. */
const extract = (path: string, size: number) => `LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(\`data\`, '$.${path}')), 'null'), ${size})`;

/** The real column for a JSON field, when there is one (used to search with an index). */
export function columnFor(col: Collection, field: string) {
  return COLUMNS[col]?.find((c) => c.path === field)?.name;
}

export function schemaStatements(): string[] {
  const tables = COLLECTIONS.map((col) => {
    const cols = COLUMNS[col] ?? [];
    const lines = [
      "`id` VARCHAR(64) NOT NULL",
      "`data` JSON NOT NULL",
      `\`created_at\` VARCHAR(40) GENERATED ALWAYS AS (${extract("createdAt", 40)}) STORED`,
      ...cols.map((c) => `\`${c.name}\` VARCHAR(191) GENERATED ALWAYS AS (${extract(c.path, 191)}) STORED`),
      "`saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)",
      "PRIMARY KEY (`id`)",
      "KEY `idx_created_at` (`created_at`)",
      ...cols
        .filter((c) => c.index)
        .map((c) => `${c.index === "unique" ? "UNIQUE KEY" : "KEY"} \`idx_${c.name}\` (\`${c.name}\`)`),
    ];
    return `CREATE TABLE IF NOT EXISTS \`${tableName(col)}\` (\n  ${lines.join(",\n  ")}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;
  });
  const meta = `CREATE TABLE IF NOT EXISTS \`${META_TABLE}\` (
  \`key\` VARCHAR(64) NOT NULL,
  \`value\` JSON NULL,
  \`saved_at\` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (\`key\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;
  return [...tables, meta];
}
