import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/http";

const SECTIONS = ["hero", "featuredProductIds", "promos", "announcement", "footer", "contact", "social"] as const;
const schema = z.object({ section: z.enum(SECTIONS), value: z.unknown() });

/** GET /api/content → website content (hero, promos, footer…). */
export const GET = route(async () => (await db().getMeta("content")) ?? {});

/** PATCH /api/content { section, value }: replaces one content section. */
export const PATCH = route(async (req) => {
  const { section, value } = await body(req, schema);
  return db().transaction(async (tx) => {
    const current = (await tx.getMeta<Record<string, unknown>>("content")) ?? {};
    const next = { ...current, [section]: value };
    await tx.setMeta("content", next);
    return next;
  });
});
