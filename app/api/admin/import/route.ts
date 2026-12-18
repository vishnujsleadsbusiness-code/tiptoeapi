import { z } from "zod";
import { body, route } from "@/lib/http";
import { importAll } from "@/lib/services/data";

const schema = z.object({
  mode: z.enum(["replace", "merge"]).default("replace"),
  backup: z.looseObject({ app: z.string().optional() }),
});

/**
 * POST /api/admin/import { mode, backup }
 * Restores a backup file. Also accepts the older backups the admin panel made when data was
 * kept in the browser, so that data can be moved into the database.
 */
export const POST = route(async (req) => {
  const { mode, backup } = await body(req, schema);
  return importAll(backup, mode);
});
