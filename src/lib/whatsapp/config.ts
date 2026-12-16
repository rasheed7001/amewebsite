import "server-only";

/**
 * WhatsApp Cloud API settings, all from environment variables.
 * Nothing here is ever logged or sent to the browser.
 */
export function waConfig() {
  const env = process.env;
  return {
    token: env.WA_TOKEN ?? "",
    phoneId: env.WA_PHONE_ID ?? "",
    wabaId: env.WA_WABA_ID ?? "",
    verifyToken: env.WA_VERIFY_TOKEN ?? "",
    appSecret: env.WA_APP_SECRET ?? "",
    catalogId: env.WA_CATALOG_ID ?? "",
    displayNumber: (env.WA_DISPLAY_NUMBER ?? "").replace(/\D/g, ""),
    graphVersion: env.GRAPH_VERSION || "v25.0",
    /** Overridable only so tests can point at a mock server. */
    graphBase: (env.WA_GRAPH_BASE || "https://graph.facebook.com").replace(/\/$/, ""),
    businessName: env.BUSINESS_NAME || "Alwarpet Midnight Express",
    siteUrl: (env.SITE_URL || "https://ame.nextaiq.in").replace(/\/$/, ""),
    currency: env.CURRENCY || "INR",
    thumbnailSku: env.CATALOG_THUMBNAIL_SKU ?? "",
    deliveryCharge: Math.max(0, Math.round(Number(env.DELIVERY_CHARGE) || 0)),
    enableCod: (env.ENABLE_COD ?? "true").toLowerCase() !== "false",
  };
}
export type WaConfig = ReturnType<typeof waConfig>;

/** True when the bot can receive and send messages. */
export const waReady = (c = waConfig()) => Boolean(c.token && c.phoneId && c.appSecret && c.verifyToken);

/** Which settings are present (never their values), for the admin page. */
export function waStatus() {
  const c = waConfig();
  return {
    WA_TOKEN: !!c.token,
    WA_PHONE_ID: !!c.phoneId,
    WA_WABA_ID: !!c.wabaId,
    WA_VERIFY_TOKEN: !!c.verifyToken,
    WA_APP_SECRET: !!c.appSecret,
    WA_CATALOG_ID: !!c.catalogId,
    WA_DISPLAY_NUMBER: !!c.displayNumber,
  };
}
