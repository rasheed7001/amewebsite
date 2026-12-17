#!/usr/bin/env node
/**
 * Read-only check of the WhatsApp / catalog setup against Meta's Graph API.
 *
 *   node --env-file=.env.local scripts/wa-check.mjs
 *
 * Prints names, ids and permission names only — never the token.
 */
const env = process.env;
const V = env.GRAPH_VERSION || "v25.0";
const BASE = `https://graph.facebook.com/${V}`;
const token = env.WA_TOKEN;
if (!token) {
  console.error("WA_TOKEN is not set.");
  process.exit(1);
}

async function get(path, params = {}) {
  const url = new URL(`${BASE}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => ({}));
  return res.ok ? { ok: true, data } : { ok: false, error: `${data.error?.code ?? res.status} ${data.error?.message ?? ""}`.trim() };
}
const line = (label, r, fmt) => console.log(`${r.ok ? "✓" : "✗"} ${label}: ${r.ok ? fmt(r.data) : r.error}`);

const me = await get("me", { fields: "id,name" });
line("Token belongs to", me, (d) => `${d.name ?? "?"} (id ${d.id})`);

const dbg = await get("debug_token", { input_token: token });
line("Token permissions", dbg, (d) => {
  const x = d.data ?? {};
  const scopes = x.scopes ?? [];
  const need = ["whatsapp_business_messaging", "whatsapp_business_management", "catalog_management"];
  const missing = need.filter((s) => !scopes.includes(s));
  const exp = x.expires_at ? (x.expires_at === 0 ? "never expires" : `expires ${new Date(x.expires_at * 1000).toISOString().slice(0, 10)}`) : "never expires";
  const cat = (x.granular_scopes ?? []).find((g) => g.scope === "catalog_management");
  return `${scopes.join(", ") || "(none)"} · ${exp}${missing.length ? ` · MISSING: ${missing.join(", ")}` : ""}${cat?.target_ids ? ` · catalog_management limited to ids: ${cat.target_ids.join(", ")}` : ""}`;
});

if (env.WA_PHONE_ID) {
  line("Phone number", await get(env.WA_PHONE_ID, { fields: "display_phone_number,verified_name,quality_rating" }), (d) => `${d.display_phone_number} · ${d.verified_name} · quality ${d.quality_rating ?? "?"}`);
}

if (env.WA_WABA_ID) {
  line("WhatsApp Business Account", await get(env.WA_WABA_ID, { fields: "id,name" }), (d) => `${d.name} (id ${d.id})`);
  line("Catalogs connected to this WhatsApp account", await get(`${env.WA_WABA_ID}/product_catalogs`, { fields: "id,name" }), (d) =>
    (d.data ?? []).length ? d.data.map((c) => `${c.name} (id ${c.id})`).join("; ") : "none connected",
  );
}

if (env.WA_CATALOG_ID) {
  const cat = await get(env.WA_CATALOG_ID, { fields: "id,name,product_count,business{id,name}" });
  line(`WA_CATALOG_ID (${env.WA_CATALOG_ID})`, cat, (d) => `catalog "${d.name}", ${d.product_count ?? 0} products, owned by ${d.business?.name ?? "?"} (id ${d.business?.id ?? "?"})`);
  if (!cat.ok) {
    // Maybe it's some other kind of object.
    const any = await get(env.WA_CATALOG_ID, { metadata: "1", fields: "id,name" });
    line("  …what that id is", any, (d) => `${d.name ?? "(no name)"} · type ${d.metadata?.type ?? "unknown"}`);
  }
}
