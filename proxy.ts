import { NextResponse, type NextRequest } from "next/server";
import { isAllowedOrigin } from "./lib/cors";

/**
 * CORS: lets the admin panel (another origin, e.g. http://localhost:3011) call this API from the browser.
 * Only origins listed in ADMIN_PANEL_URL (comma separated) are allowed.
 */
// The rules live in lib/cors.ts (also used by /api/health to show them). Previous inline version:
// const allowed = (process.env.ADMIN_PANEL_URL ?? "http://localhost:3011")
//   .split(",")
//   .map((s) => s.trim().replace(/\/$/, ""))
//   .filter(Boolean);
// 
// /**
//  * ALLOW_LOCALHOST=true also accepts any http://localhost:<port> or 127.0.0.1 address, so the admin
//  * panel works whichever port `npm run dev` picks. Keep it false on a live server.
//  */
// const allowLocalhost = process.env.ALLOW_LOCALHOST === "true";
// const LOCALHOST = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const corsHeaders = {
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "600",
  Vary: "Origin",
};

export function proxy(request: NextRequest) {
  const origin = request.headers.get("origin") ?? "";
  const isAllowed = isAllowedOrigin(origin);
  // const isAllowed = allowed.includes(origin) || (allowLocalhost && LOCALHOST.test(origin)); // before (see above)

  if (request.method === "OPTIONS") {
    return new NextResponse(null, {
      status: isAllowed ? 204 : 403,
      headers: { ...(isAllowed && { "Access-Control-Allow-Origin": origin }), ...corsHeaders },
    });
  }

  const response = NextResponse.next();
  if (isAllowed) response.headers.set("Access-Control-Allow-Origin", origin);
  Object.entries(corsHeaders).forEach(([k, v]) => response.headers.set(k, v));
  return response;
}

export const config = {
  matcher: "/api/:path*",
};
