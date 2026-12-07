/**
 * Admin sign-in: one password (ADMIN_PASSWORD) and an HMAC-signed session
 * cookie (signed with SESSION_SECRET). Uses Web Crypto so it also runs in proxy.ts.
 */

export const SESSION_COOKIE = "ame_admin";
export const SESSION_HOURS = 12;

const enc = new TextEncoder();

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set (32+ characters).");
    return "dev-only-insecure-session-secret-change-me!!";
  }
  return s;
}

async function hmac(data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Buffer.from(sig).toString("base64url");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Returns a cookie value valid for SESSION_HOURS. */
export async function createSession() {
  const expires = Date.now() + SESSION_HOURS * 3600_000;
  const payload = `admin.${expires}`;
  return `${payload}.${await hmac(payload)}`;
}

export async function verifySession(value: string | undefined) {
  if (!value) return false;
  const i = value.lastIndexOf(".");
  if (i < 0) return false;
  const payload = value.slice(0, i);
  const [who, exp] = payload.split(".");
  if (who !== "admin" || !(Number(exp) > Date.now())) return false;
  return safeEqual(value.slice(i + 1), await hmac(payload));
}

export async function checkPassword(input: string) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  // Compare HMACs so the comparison time doesn't depend on the password length.
  return safeEqual(await hmac(`pw:${input}`), await hmac(`pw:${expected}`));
}
