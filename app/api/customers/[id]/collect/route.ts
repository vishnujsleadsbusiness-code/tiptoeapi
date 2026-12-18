import { body, route } from "@/lib/http";
import { collectBalance } from "@/lib/services/actions";
import { collectSchema, idSchema } from "@/lib/validation";

/** POST /api/customers/:id/collect { amount, method, reference? }: payment against pending balances, oldest first. */
export const POST = route<{ id: string }>(async (req, { params, user }) => {
  const { amount, method, reference } = await body(req, collectSchema);
  return collectBalance(idSchema.parse(params.id), amount, method, reference, user.name);
});
