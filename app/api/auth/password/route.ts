import { z } from "zod";
import { getAdmin, hashPassword, verifyPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, body, route } from "@/lib/http";

const schema = z.object({ current: z.string().min(1), next: z.string().min(8, "Use at least 8 characters").max(200) });

/** POST /api/auth/password { current, next }: changes the admin password. */
export const POST = route(async (req) => {
  const { current, next } = await body(req, schema);
  const admin = await getAdmin();
  if (!verifyPassword(current, admin.passwordHash)) throw new ApiError(400, "Current password is incorrect.");
  await db().setMeta("admin", { ...admin, passwordHash: hashPassword(next) });
  return { changed: true };
});
