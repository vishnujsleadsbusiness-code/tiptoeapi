import { body, route } from "@/lib/http";
import { updateOrderStatus } from "@/lib/services/actions";
import { idSchema, orderStatusSchema } from "@/lib/validation";

/** POST /api/orders/:id/status { status, note? }: also restocks when an order is cancelled or returned. */
export const POST = route<{ id: string }>(async (req, { params, user }) => {
  const { status, note } = await body(req, orderStatusSchema);
  return updateOrderStatus(idSchema.parse(params.id), status, note, user.name);
});
