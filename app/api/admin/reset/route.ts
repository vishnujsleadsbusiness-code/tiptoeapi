import { z } from "zod";
import { ApiError, body, route } from "@/lib/http";
import { resetAll } from "@/lib/services/data";

const schema = z.object({ confirm: z.string() });

/** POST /api/admin/reset { confirm: "RESET" }: deletes all store data. The sign-in account is kept. */
export const POST = route(async (req) => {
  const { confirm } = await body(req, schema);
  if (confirm !== "RESET") throw new ApiError(400, 'Send { "confirm": "RESET" } to delete all data.');
  await resetAll();
  return { reset: true };
});
