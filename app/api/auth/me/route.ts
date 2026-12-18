import { getAdmin } from "@/lib/auth";
import { route } from "@/lib/http";

/** GET /api/auth/me → the signed-in admin (checks that the token is still valid). */
export const GET = route(async () => {
  const { email, name, role } = await getAdmin();
  return { email, name, role };
});
