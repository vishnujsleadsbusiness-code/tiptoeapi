import { body, route } from "@/lib/http";
import { adjustStock } from "@/lib/services/actions";
import { stockAdjustSchema } from "@/lib/validation";

/** POST /api/inventory/adjust { adjustments: [{ productId, variantKind, variantKey, type, quantity, reason }] } */
export const POST = route(async (req, { user }) => {
  const { adjustments } = await body(req, stockAdjustSchema);
  return adjustStock(adjustments, user.name);
});
