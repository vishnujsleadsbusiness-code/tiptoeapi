import { body, route } from "@/lib/http";
import { updatePosSale } from "@/lib/services/actions";
import { idSchema, posSaleSchema } from "@/lib/validation";

type Params = { id: string };

/** PATCH /api/pos/sales/:id — edits an existing POS bill and reconciles inventory deltas atomically. */
export const PATCH = route<Params>(async (req, { params, user }) => {
  const id = idSchema.parse(params.id);
  const input = await body(req, posSaleSchema);
  return updatePosSale(id, input, user.name);
});
