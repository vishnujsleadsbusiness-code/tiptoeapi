import { ZodError, type ZodType } from "zod";
import { readToken, type SessionUser } from "./auth";

/** An error with an HTTP status and a message that is safe to show in the admin panel. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface RouteCtx<P> {
  user: SessionUser;
  params: P;
}

function errorResponse(e: unknown) {
  if (e instanceof ApiError) return Response.json({ ok: false, error: e.message }, { status: e.status });
  if (e instanceof ZodError) {
    const first = e.issues[0];
    const where = first?.path.length ? `${first.path.join(".")}: ` : "";
    return Response.json({ ok: false, error: `${where}${first?.message ?? "Invalid data"}` }, { status: 400 });
  }
  const err = e as { code?: string | number; message?: string };
  const msg = err?.message ?? "";
  if (err?.code === "ER_DUP_ENTRY") return Response.json({ ok: false, error: "A record with the same number already exists." }, { status: 409 });
  if (/maximum allowed size|exceeds the maximum/i.test(msg)) {
    return Response.json({ ok: false, error: "This record is too large to save (too many or too big images)." }, { status: 413 });
  }
  if (["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "PROTOCOL_CONNECTION_LOST", "ER_ACCESS_DENIED_ERROR", 14].includes(err?.code as never)) {
    console.error("[tiptoeapi] database unreachable:", msg);
    return Response.json({ ok: false, error: "The database is not reachable. Check the API server's database settings." }, { status: 503 });
  }
  console.error("[tiptoeapi]", e);
  return Response.json({ ok: false, error: msg && process.env.NODE_ENV !== "production" ? msg : "Something went wrong on the server." }, { status: 500 });
}

type Handler<P> = (req: Request, ctx: RouteCtx<P>) => Promise<unknown>;

/**
 * Wraps a route handler: checks the sign-in token, runs the handler and sends
 * `{ ok: true, data }`, or `{ ok: false, error }` with a matching status code.
 */
export function route<P = Record<string, never>>(handler: Handler<P>, opts: { auth?: boolean } = {}) {
  return async (req: Request, context?: { params?: Promise<P> }) => {
    // Read the request outside try/catch: it marks the route as per-request for Next.js,
    // and the signal Next.js throws for that must not be turned into an error response.
    const authorization = req.headers.get("authorization");
    try {
      const user = await readToken(authorization);
      if (opts.auth !== false && !user) throw new ApiError(401, "Your session has ended. Please sign in again.");
      const params = (context?.params ? await context.params : {}) as P;
      const data = await handler(req, { user: user ?? { email: "", name: "Guest", role: "" }, params });
      return Response.json({ ok: true, data: data ?? null }, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Reads and checks a JSON body. */
export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "The request body is not valid JSON.");
  }
  return schema.parse(raw);
}
