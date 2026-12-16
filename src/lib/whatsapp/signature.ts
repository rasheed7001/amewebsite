import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Checks Meta's X-Hub-Signature-256 header: "sha256=" + HMAC-SHA256 of the raw
 * request body, keyed with the app secret. Must be computed on the raw bytes,
 * before any JSON parsing.
 */
export function validSignature(rawBody: string, header: string | null, appSecret: string) {
  if (!header || !appSecret || !header.startsWith("sha256=")) return false;
  const given = Buffer.from(header.slice(7), "hex");
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  return given.length === expected.length && timingSafeEqual(given, expected);
}
