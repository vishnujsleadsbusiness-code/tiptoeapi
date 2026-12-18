import { z } from "zod";
import { getAdmin, hashPassword, verifyPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, body, route } from "@/lib/http";

const schema = z.object({ token: z.string().trim().min(1).max(40), password: z.string().min(8).max(200) });

/** POST /api/auth/reset { token, password }: sets a new password with the one-time reset code. */
export const POST = route(
  async (req) => {
    const { token, password } = await body(req, schema);
    const saved = await db().getMeta<{ tokenHash: string; expiresAt: number }>("admin-reset");
    if (!saved || !verifyPassword(token.toUpperCase(), saved.tokenHash)) throw new ApiError(400, "This reset code is invalid.");
    if (Date.now() > saved.expiresAt) throw new ApiError(400, "This reset code has expired.");
    const admin = await getAdmin();
    await db().setMeta("admin", { ...admin, passwordHash: hashPassword(password) });
    await db().setMeta("admin-reset", null);
    return { changed: true };
  },
  { auth: false },
);
