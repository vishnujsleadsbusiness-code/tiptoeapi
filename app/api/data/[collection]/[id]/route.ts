import { isCollection } from "@/lib/collections";
import { db } from "@/lib/db";
import { ApiError, body, route } from "@/lib/http";
import { patchDoc } from "@/lib/services/data";
import { docSchema, idSchema, patchSchema } from "@/lib/validation";

type Params = { collection: string; id: string };

function target(params: Params) {
  if (!isCollection(params.collection)) throw new ApiError(404, `Unknown data set "${params.collection}"`);
  return { col: params.collection, id: idSchema.parse(params.id) };
}

/** GET /api/data/:collection/:id */
export const GET = route<Params>(async (_req, { params }) => {
  const { col, id } = target(params);
  const doc = await db().get(col, id);
  if (!doc) throw new ApiError(404, "Not found");
  return doc;
});

/** PATCH /api/data/:collection/:id { set: {...}, unset?: [...] } → the saved record. */
export const PATCH = route<Params>(async (req, { params }) => {
  const { col, id } = target(params);
  const { set, unset } = await body(req, patchSchema);
  return patchDoc(col, id, set, unset);
});

/** PUT /api/data/:collection/:id { ...whole record } → replaces it. */
export const PUT = route<Params>(async (req, { params }) => {
  const { col, id } = target(params);
  const doc = await body(req, docSchema);
  const saved = { ...doc, id };
  await db().put(col, saved);
  return saved;
});

/** DELETE /api/data/:collection/:id */
export const DELETE = route<Params>(async (_req, { params }) => {
  const { col, id } = target(params);
  await db().remove(col, [id]);
  return { removed: 1 };
});
