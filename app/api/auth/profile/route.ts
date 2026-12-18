import { z } from "zod";
import { getAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { body, route } from "@/lib/http";

const schema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: z.email().max(200).optional(),
  role: z.string().trim().max(80).optional(),
});

/** PATCH /api/auth/profile { name?, email?, role? }: changes the admin's own details (the sign-in email too). */
export const PATCH = route(async (req) => {
  const patch = await body(req, schema);
  const admin = await getAdmin();
  const next = { ...admin, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) };
  await db().setMeta("admin", next);
  return { email: next.email, name: next.name, role: next.role };
});
