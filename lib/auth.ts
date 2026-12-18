import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./db";
import { env } from "./env";
import { ApiError } from "./http";

export interface AdminAccount {
  email: string;
  name: string;
  role: string;
  passwordHash: string;
}

export interface SessionUser {
  email: string;
  name: string;
  role: string;
}

/* ---------------- Passwords ---------------- */

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string) {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(password, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * The admin account. Until it is saved in the database (first password or profile change),
 * the ADMIN_EMAIL / ADMIN_PASSWORD environment variables are used.
 */
export async function getAdmin(): Promise<AdminAccount> {
  const saved = await db().getMeta<AdminAccount>("admin");
  if (saved) return saved;
  if (!env.adminEmail || !env.adminPassword) throw new ApiError(500, "ADMIN_EMAIL and ADMIN_PASSWORD are not set on the API server.");
  return { email: env.adminEmail, name: env.adminName, role: "Super Admin", passwordHash: hashPassword(env.adminPassword) };
}

export async function checkLogin(email: string, password: string): Promise<SessionUser | null> {
  const saved = await db().getMeta<AdminAccount>("admin");
  if (saved) {
    if (email.trim().toLowerCase() !== saved.email.toLowerCase() || !verifyPassword(password, saved.passwordHash)) return null;
    return { email: saved.email, name: saved.name, role: saved.role };
  }
  if (!env.adminEmail || !env.adminPassword) throw new ApiError(500, "ADMIN_EMAIL and ADMIN_PASSWORD are not set on the API server.");
  const sameEmail = email.trim().toLowerCase() === env.adminEmail.toLowerCase();
  const a = createHash("sha256").update(password).digest();
  const b = createHash("sha256").update(env.adminPassword).digest();
  if (!sameEmail || !timingSafeEqual(a, b)) return null;
  return { email: env.adminEmail, name: env.adminName, role: "Super Admin" };
}

/* ---------------- Tokens ---------------- */

function secret() {
  if (env.jwtSecret.length < 32) throw new ApiError(500, "JWT_SECRET must be set on the API server (at least 32 characters).");
  return new TextEncoder().encode(env.jwtSecret);
}

export async function createToken(user: SessionUser, remember: boolean) {
  return new SignJWT({ name: user.name, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.email)
    .setIssuedAt()
    .setExpirationTime(remember ? "30d" : "12h")
    .sign(secret());
}

export async function readToken(header: string | null): Promise<SessionUser | null> {
  const token = header?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    return { email: payload.sub, name: String(payload.name ?? "Admin"), role: String(payload.role ?? "Admin") };
  } catch {
    return null;
  }
}
