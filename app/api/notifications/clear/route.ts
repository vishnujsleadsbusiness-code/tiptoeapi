import { db } from "@/lib/db";
import { route } from "@/lib/http";

/** POST /api/notifications/clear: removes every notification. */
export const POST = route(async () => {
  await db().clear("notifications");
  return { cleared: true };
});
