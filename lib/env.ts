/**
 * Server settings, read from environment variables (.env.local in development).
 *
 *   FIREBASE_DATABASE=true   → every read and write goes to Firebase Firestore
 *   FIREBASE_DATABASE=false  → every read and write goes to MySQL
 */

function flag(value: string | undefined, fallback: boolean) {
  if (value === undefined || value.trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

export const env = {
  /** true = Firebase Firestore, false = MySQL. Also accepts the lower-case name `firebasedatabase`. */
  useFirebase: flag(process.env.FIREBASE_DATABASE ?? process.env.firebasedatabase, false),

  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID ?? "",
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL ?? "",
    // Keys pasted into .env keep "\n" as two characters; turn them back into line breaks.
    privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"),
    databaseId: process.env.FIREBASE_DATABASE_ID || undefined,
  },

  mysqlUrl: process.env.MYSQL_DATABASE_URL ?? "",

  /** Browser origins allowed to call the API (comma separated). */
  allowedOrigins: (process.env.ADMIN_PANEL_URL ?? "http://localhost:3011")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean),

  jwtSecret: process.env.JWT_SECRET ?? "",

  /** First sign-in account, used until a password is changed from the admin panel. */
  adminEmail: process.env.ADMIN_EMAIL ?? "",
  adminPassword: process.env.ADMIN_PASSWORD ?? "",
  adminName: process.env.ADMIN_NAME ?? "Admin",
};

export type DatabaseKind = "firebase" | "mysql";
export const databaseKind = (): DatabaseKind => (env.useFirebase ? "firebase" : "mysql");
