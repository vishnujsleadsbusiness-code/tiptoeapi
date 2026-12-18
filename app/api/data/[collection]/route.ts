import { isCollection } from "@/lib/collections";
import { db } from "@/lib/db";
import { ApiError, body, route } from "@/lib/http";
import { listSorted } from "@/lib/services/data";
import { docSchema } from "@/lib/validation";

type Params = { collection: string };

function collectionOf(name: string) {
  if (!isCollection(name)) throw new ApiError(404, `Unknown data set "${name}"`);
  return name;
}

/** GET /api/data/:collection → every record, newest first. */
export const GET = route<Params>(async (_req, { params }) => listSorted(collectionOf(params.collection)));

/** POST /api/data/:collection { id, ...fields } → saves a new record (or replaces one with the same id). */
export const POST = route<Params>(async (req, { params }) => {
  const col = collectionOf(params.collection);
  const doc = await body(req, docSchema);
  await db().put(col, doc);
  return doc;
});
