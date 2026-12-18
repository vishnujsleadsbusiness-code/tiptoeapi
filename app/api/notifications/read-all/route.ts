import { db } from "@/lib/db";
import { route } from "@/lib/http";

/** POST /api/notifications/read-all: marks every notification as read. */
export const POST = route(async () => {
  const unread = (await db().list("notifications")).filter((n) => !n.read);
  await db().putMany("notifications", unread.map((n) => ({ ...n, read: true })));
  return { updated: unread.length };
});
