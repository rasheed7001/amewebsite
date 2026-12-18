import "server-only";
import { waConfig } from "./config";

/**
 * Thin client for the WhatsApp Cloud API (Graph API), using built-in fetch.
 * Interactive message limits enforced here: button titles ≤ 20 chars, max 3
 * buttons; list rows ≤ 10 in total, row titles ≤ 24, descriptions ≤ 72.
 */

export interface SendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

async function graph(path: string, body: unknown, method = "POST"): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const c = waConfig();
  const res = await fetch(`${c.graphBase}/${c.graphVersion}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  }).catch((e: Error) => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }) as const);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = (data.error ?? {}) as { message?: string; code?: number };
    // Log the error only: never the token or the request body.
    console.error(`[whatsapp] ${method} ${path.split("?")[0]} failed (${res.status}): ${err.code ?? ""} ${err.message ?? ""}`);
  }
  return { ok: res.ok, data };
}

export { graph as graphRequest };

async function send(to: string, message: Record<string, unknown>): Promise<SendResult> {
  const c = waConfig();
  const { ok, data } = await graph(`${c.phoneId}/messages`, {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    ...message,
  });
  if (!ok) return { ok, error: ((data.error as { message?: string }) ?? {}).message ?? "send failed" };
  const messageId = ((data.messages as { id: string }[] | undefined) ?? [])[0]?.id;
  return { ok, messageId };
}

export const sendText = (to: string, text: string) =>
  send(to, { type: "text", text: { body: clip(text, 4096), preview_url: false } });

export interface Button {
  id: string;
  title: string;
}
export const sendButtons = (to: string, text: string, buttons: Button[], opts: { footer?: string; imageUrl?: string | null } = {}) =>
  send(to, {
    type: "interactive",
    interactive: {
      type: "button",
      ...(opts.imageUrl ? { header: { type: "image", image: { link: opts.imageUrl } } } : {}),
      body: { text: clip(text, 1024) },
      ...(opts.footer ? { footer: { text: clip(opts.footer, 60) } } : {}),
      action: {
        buttons: buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id.slice(0, 256), title: clip(b.title, 20) } })),
      },
    },
  });

export interface ListRow {
  id: string;
  title: string;
  description?: string;
}
export const sendList = (to: string, text: string, button: string, sections: { title: string; rows: ListRow[] }[]) =>
  send(to, {
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: clip(text, 1024) },
      action: {
        button: clip(button, 20),
        sections: sections.map((s) => ({
          title: clip(s.title, 24),
          rows: s.rows.map((r) => ({
            id: r.id.slice(0, 200),
            title: clip(r.title, 24),
            ...(r.description ? { description: clip(r.description, 72) } : {}),
          })),
        })),
      },
    },
  });

/** Opens the full WhatsApp catalog (needs a connected catalog). */
export const sendCatalog = (to: string, text: string, thumbnailSku: string) =>
  send(to, {
    type: "interactive",
    interactive: {
      type: "catalog_message",
      body: { text: clip(text, 1024) },
      action: { name: "catalog_message", ...(thumbnailSku ? { parameters: { thumbnail_product_retailer_id: thumbnailSku } } : {}) },
    },
  });

/**
 * Multi-product message: up to 30 dishes from the catalog in up to 10 sections.
 * Customers can add several to WhatsApp's cart and send it in one go.
 */
export const sendProductList = (
  to: string,
  header: string,
  text: string,
  catalogId: string,
  sections: { title: string; skus: string[] }[],
) =>
  send(to, {
    type: "interactive",
    interactive: {
      type: "product_list",
      header: { type: "text", text: clip(header, 60) },
      body: { text: clip(text, 1024) },
      action: {
        catalog_id: catalogId,
        sections: sections.slice(0, 10).map((s) => ({
          title: clip(s.title, 24),
          product_items: s.skus.map((id) => ({ product_retailer_id: id })),
        })),
      },
    },
  });

/** A message with one button that opens a web link (e.g. the mini shop or a payment page). */
export const sendCtaUrl = (to: string, text: string, buttonText: string, url: string, footer?: string, imageUrl?: string | null) =>
  send(to, {
    type: "interactive",
    interactive: {
      type: "cta_url",
      ...(imageUrl ? { header: { type: "image", image: { link: imageUrl } } } : {}),
      body: { text: clip(text, 1024) },
      ...(footer ? { footer: { text: clip(footer, 60) } } : {}),
      action: { name: "cta_url", parameters: { display_text: clip(buttonText, 20), url } },
    },
  });

/** Asks the customer to share a location pin. */
export const sendLocationRequest = (to: string, text: string) =>
  send(to, {
    type: "interactive",
    interactive: { type: "location_request_message", body: { text: clip(text, 1024) }, action: { name: "send_location" } },
  });

/** Blue ticks on the customer's message. Failures are ignored. */
export async function markRead(messageId: string) {
  const c = waConfig();
  await graph(`${c.phoneId}/messages`, { messaging_product: "whatsapp", status: "read", message_id: messageId });
}
