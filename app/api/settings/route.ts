import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/http";

const SECTIONS = ["store", "currency", "tax", "shipping", "profile"] as const;
const schema = z.object({ section: z.enum(SECTIONS), value: z.record(z.string(), z.unknown()) });

/** GET /api/settings → store settings (the theme is not here: it is saved on each device). */
export const GET = route(async () => (await db().getMeta("settings")) ?? {});

/** PATCH /api/settings { section, value }: changes fields of one settings section. */
export const PATCH = route(async (req) => {
  const { section, value } = await body(req, schema);
  return db().transaction(async (tx) => {
    const current = ((await tx.getMeta<Record<string, Record<string, unknown>>>("settings")) ?? {}) as Record<string, Record<string, unknown>>;
    const next = { ...current, [section]: { ...(current[section] ?? {}), ...value } };
    await tx.setMeta("settings", next);
    return next;
  });
});
