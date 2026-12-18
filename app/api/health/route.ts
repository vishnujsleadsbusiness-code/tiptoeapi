import { db } from "@/lib/db";
import { route } from "@/lib/http";

/** GET /api/health: is the API up, which database is in use, and can it be reached? */
export const GET = route(
  async () => {
    const started = Date.now();
    await db().ping();
    return { status: "up", database: db().kind, latencyMs: Date.now() - started };
  },
  { auth: false },
);
