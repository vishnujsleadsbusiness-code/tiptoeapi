/**
 * Which browser addresses may call this API (CORS). Read from ADMIN_PANEL_URL: one or more
 * addresses separated by commas, spaces or semicolons. Quotes and a trailing slash are ignored,
 * so `"https://admin.example.com/"` works too.
 */
export function allowedOrigins(): string[] {
  return (process.env.ADMIN_PANEL_URL ?? "http://localhost:3011")
    .replace(/^\s*ADMIN_PANEL_URL\s*=\s*/i, "") // the whole line pasted into the value box
    .split(/[,;\s]+/)
    .map((s) => s.trim().replace(/^["']+|["']+$/g, "").replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);
}

/** ALLOW_LOCALHOST=true also accepts any http://localhost:<port> or http://127.0.0.1:<port>. */
export const allowLocalhost = () => /^\s*["']?(true|1|yes)["']?\s*$/i.test(process.env.ALLOW_LOCALHOST ?? "");

const LOCALHOST = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function isAllowedOrigin(origin: string) {
  const o = origin.toLowerCase();
  return allowedOrigins().includes(o) || (allowLocalhost() && LOCALHOST.test(o));
}
