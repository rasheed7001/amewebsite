import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side Supabase client using the service_role (secret) key.
 * Never import this from client components; the key bypasses row level security.
 */
let client: SupabaseClient | null = null;

export function sb(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "x-application-name": "ame-website" } },
  });
  return client;
}

/** The business this deployment serves. Every row is scoped to it. */
export const BUSINESS_ID = () => process.env.BUSINESS_ID || "ame";

/** Throws a readable error when a Supabase call fails. */
export function must<T>(res: { data: T; error: { message: string; code?: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}${res.error.code ? ` (${res.error.code})` : ""}`);
  return res.data;
}
