import { route } from "@/lib/http";
import { exportAll } from "@/lib/services/data";

/** GET /api/admin/export → a full backup of every data set, settings and content. */
export const GET = route(async () => exportAll());
