#!/usr/bin/env node
/**
 * Creates an admin account (or resets an existing one's password).
 *
 *   node --env-file=.env.local scripts/create-admin.mjs
 *   node --env-file=.env.local scripts/create-admin.mjs --email you@example.com --role owner
 *
 * Asks for the password without echoing it. The password is stored only as a
 * scrypt hash (same format as src/lib/auth.ts). Resetting a password also signs
 * that admin out everywhere.
 */
import { randomBytes, scrypt as scryptCb } from "node:crypto";
import { createInterface } from "node:readline";
import { parseArgs, promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";

const { values: args } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string", default: "owner" },
    business: { type: "string" },
  },
});
const BUSINESS = args.business || process.env.BUSINESS_ID || "ame";
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (run with --env-file=.env.local).");
  process.exit(1);
}
if (!["owner", "staff"].includes(args.role)) {
  console.error('--role must be "owner" or "staff".');
  process.exit(1);
}

function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => {
        if (s.includes(question)) rl.output.write(s);
        else if (s.includes("\n") || s.includes("\r")) rl.output.write("\n");
        else rl.output.write("*".repeat(s.length));
      };
    }
    rl.question(question, (a) => {
      rl.close();
      resolve(a);
    });
  });
}

const scrypt = promisify(scryptCb);
async function hashPassword(password) {
  const N = 16384, r = 8, p = 1;
  const salt = randomBytes(16);
  const hash = await scrypt(password.normalize("NFKC"), salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

const email = (args.email || (await ask("Email: "))).trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("That doesn't look like an email address.");
  process.exit(1);
}
const name = args.name ?? (await ask("Name (optional): ")).trim();
const pw = await ask("Password (10+ characters): ", true);
if (pw.length < 10) {
  console.error("Use at least 10 characters.");
  process.exit(1);
}
if ((await ask("Password again: ", true)) !== pw) {
  console.error("The passwords don't match.");
  process.exit(1);
}

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const password_hash = await hashPassword(pw);
const existing = await sb.from("admin_users").select("id").eq("business_id", BUSINESS).eq("email", email).maybeSingle();
if (existing.error) {
  console.error(`Couldn't reach admin_users: ${existing.error.message}`);
  console.error("Did you run supabase/migrations/0002_admin_users.sql in the Supabase SQL Editor?");
  process.exit(1);
}

if (existing.data) {
  const r = await sb.from("admin_users").update({ password_hash, active: true, role: args.role, ...(name ? { name } : {}) }).eq("id", existing.data.id);
  if (r.error) throw new Error(r.error.message);
  await sb.from("admin_sessions").delete().eq("admin_id", existing.data.id);
  console.log(`Updated ${email} (${args.role}): new password set, other sessions signed out.`);
} else {
  const r = await sb.from("admin_users").insert({ business_id: BUSINESS, email, name, password_hash, role: args.role });
  if (r.error) throw new Error(r.error.message);
  console.log(`Created ${args.role} ${email}. Sign in at /admin/login.`);
}
