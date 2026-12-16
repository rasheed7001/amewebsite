import "server-only";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { BUSINESS_ID, must, sb } from "./supabase";

/**
 * Admin accounts live in Supabase (admin_users), with scrypt password hashes.
 * A sign-in creates a random session token: the browser keeps the token in an
 * httpOnly cookie and the database keeps only its SHA-256 hash (admin_sessions),
 * so signing out or removing an admin ends their session at once.
 */

export const SESSION_COOKIE = "ame_admin";
export const SESSION_HOURS = 12;
export const MIN_PASSWORD = 10;

export type AdminRole = "owner" | "staff";
export interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

type Row = Record<string, unknown>;
const toAdmin = (r: Row): AdminUser => ({
  id: Number(r.id),
  email: r.email as string,
  name: (r.name as string) ?? "",
  role: r.role as AdminRole,
  active: Boolean(r.active),
  createdAt: r.created_at as string,
  lastLoginAt: (r.last_login_at as string) ?? null,
});
const COLS = "id,email,name,role,active,created_at,last_login_at";

/* ---------- Passwords ---------- */

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const N = 16384, R = 8, P = 1, LEN = 32;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(password.normalize("NFKC"), salt, LEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [alg, n, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = await scrypt(password.normalize("NFKC"), Buffer.from(salt, "base64url"), expected.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
  });
  return timingSafeEqual(actual, expected);
}

// Checked when the email is unknown, so a wrong email takes as long as a wrong password.
let dummyHash: Promise<string> | null = null;

/** Returns the admin when the email and password match an active account. */
export async function checkLogin(email: string, password: string): Promise<AdminUser | null> {
  const row = must(
    await sb()
      .from("admin_users")
      .select(`${COLS},password_hash`)
      .eq("business_id", BUSINESS_ID())
      .eq("email", email.trim().toLowerCase())
      .maybeSingle(),
    "Signing in",
  ) as Row | null;
  if (!row) {
    await verifyPassword(password, await (dummyHash ??= hashPassword("not-a-real-password")));
    return null;
  }
  if (!(await verifyPassword(password, row.password_hash as string)) || !row.active) return null;
  return toAdmin(row);
}

/* ---------- Sessions ---------- */

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Creates a session and returns the cookie value. */
export async function createSession(adminId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_HOURS * 3600_000).toISOString();
  must(
    await sb().from("admin_sessions").insert({ token_hash: sha256(token), admin_id: adminId, expires_at: expires }),
    "Starting session",
  );
  must(await sb().from("admin_users").update({ last_login_at: new Date().toISOString() }).eq("id", adminId), "Signing in");
  // Housekeeping: drop expired sessions.
  await sb().from("admin_sessions").delete().lt("expires_at", new Date().toISOString());
  return token;
}

/** The signed-in admin for a cookie value, or null. */
export async function getSessionAdmin(token: string | undefined): Promise<AdminUser | null> {
  if (!token || token.length > 100) return null;
  const { data, error } = await sb()
    .from("admin_sessions")
    .select(`expires_at, admin_users!inner(${COLS},business_id)`)
    .eq("token_hash", sha256(token))
    .maybeSingle();
  if (error || !data) return null;
  const user = (Array.isArray(data.admin_users) ? data.admin_users[0] : data.admin_users) as Row | undefined;
  if (!user || !user.active || user.business_id !== BUSINESS_ID()) return null;
  if (new Date(data.expires_at as string).getTime() <= Date.now()) return null;
  return toAdmin(user);
}

export async function endSession(token: string | undefined) {
  if (token) await sb().from("admin_sessions").delete().eq("token_hash", sha256(token));
}

/* ---------- Managing admins ---------- */

export async function listAdmins(): Promise<AdminUser[]> {
  const rows = must(
    await sb().from("admin_users").select(COLS).eq("business_id", BUSINESS_ID()).order("created_at"),
    "Loading admins",
  );
  return ((rows ?? []) as Row[]).map(toAdmin);
}

export async function createAdmin(input: { email: string; name: string; password: string; role: AdminRole }) {
  const { error } = await sb()
    .from("admin_users")
    .insert({
      business_id: BUSINESS_ID(),
      email: input.email.trim().toLowerCase(),
      name: input.name.trim(),
      password_hash: await hashPassword(input.password),
      role: input.role,
    });
  if (error?.code === "23505") throw new Error("An admin with that email already exists.");
  if (error) throw new Error(`Adding admin: ${error.message}`);
}

/** Sets a new password and signs the admin out everywhere else. */
export async function setPassword(adminId: number, password: string, keepToken?: string) {
  must(
    await sb()
      .from("admin_users")
      .update({ password_hash: await hashPassword(password) })
      .eq("business_id", BUSINESS_ID())
      .eq("id", adminId),
    "Changing password",
  );
  let q = sb().from("admin_sessions").delete().eq("admin_id", adminId);
  if (keepToken) q = q.neq("token_hash", sha256(keepToken));
  must(await q, "Ending other sessions");
}

export async function setAdminActive(adminId: number, active: boolean) {
  must(
    await sb().from("admin_users").update({ active }).eq("business_id", BUSINESS_ID()).eq("id", adminId),
    "Updating admin",
  );
  if (!active) must(await sb().from("admin_sessions").delete().eq("admin_id", adminId), "Ending sessions");
}

export async function deleteAdmin(adminId: number) {
  must(await sb().from("admin_users").delete().eq("business_id", BUSINESS_ID()).eq("id", adminId), "Removing admin");
}
