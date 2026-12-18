import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getAdmin, hashPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, body, route } from "@/lib/http";

const schema = z.object({ email: z.string().trim().min(1).max(200) });

/**
 * POST /api/auth/reset-request { email }
 * No email service is connected yet, so the one-time code is returned in the response and shown
 * on screen. That lets anyone who can open the sign-in page reset the password, so it only works
 * while DEMO_PASSWORD_RESET=true. Keep it off on a live server until reset emails are set up.
 */
export const POST = route(
  async (req) => {
    if (process.env.DEMO_PASSWORD_RESET !== "true") {
      throw new ApiError(501, "Password reset by email is not set up yet. Sign in and change the password in Settings, or ask the server admin.");
    }
    const { email } = await body(req, schema);
    const admin = await getAdmin();
    if (email.toLowerCase() !== admin.email.toLowerCase()) throw new ApiError(404, "No admin account found with that email.");
    const token = randomBytes(5).toString("hex").slice(0, 8).toUpperCase();
    await db().setMeta("admin-reset", { tokenHash: hashPassword(token), expiresAt: Date.now() + 15 * 60_000 });
    return { token, demo: true };
  },
  { auth: false },
);
