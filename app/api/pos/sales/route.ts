import { body, route } from "@/lib/http";
import { completePosSale } from "@/lib/services/actions";
import { posSaleSchema } from "@/lib/validation";

/** POST /api/pos/sales: rings up an in-store sale (stock, bill number, order and history in one go). */
export const POST = route(async (req, { user }) => {
  const input = await body(req, posSaleSchema);
  return completePosSale(input, user.name);
});
