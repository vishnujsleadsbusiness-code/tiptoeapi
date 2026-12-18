import { route } from "@/lib/http";
import { bootstrap } from "@/lib/services/data";

/** GET /api/bootstrap: every list plus settings and content, loaded once when the admin panel opens. */
export const GET = route(async () => bootstrap());
