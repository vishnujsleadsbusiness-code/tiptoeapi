import { isCollection } from "@/lib/collections";
import { db } from "@/lib/db";
import { ApiError, body, route } from "@/lib/http";
import { idsSchema } from "@/lib/validation";

/** POST /api/data/:collection/delete-many { ids: [...] } */
export const POST = route<{ collection: string }>(async (req, { params }) => {
  if (!isCollection(params.collection)) throw new ApiError(404, `Unknown data set "${params.collection}"`);
  const { ids } = await body(req, idsSchema);
  return { removed: await db().remove(params.collection, ids) };
});
