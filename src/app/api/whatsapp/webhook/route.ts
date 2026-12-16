import { after, NextResponse } from "next/server";
import { handleWebhook, type WebhookPayload } from "@/lib/whatsapp/bot";
import { waConfig } from "@/lib/whatsapp/config";
import { validSignature } from "@/lib/whatsapp/signature";

/**
 * WhatsApp Cloud API webhook.
 *  GET  — Meta's one-time verification (hub.challenge echo).
 *  POST — incoming messages and delivery statuses. The signature is checked on
 *         the raw body, we answer 200 at once, and the work runs after the
 *         response so Meta never times out and retries.
 */

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const { verifyToken } = waConfig();
  if (verifyToken && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === verifyToken) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 1_000_000) return new NextResponse(null, { status: 413 });
  if (!validSignature(raw, req.headers.get("x-hub-signature-256"), waConfig().appSecret)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }
  let payload: WebhookPayload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (payload.object !== "whatsapp_business_account") return new NextResponse(null, { status: 200 });

  after(async () => {
    try {
      await handleWebhook(payload);
    } catch (e) {
      console.error("[whatsapp] webhook processing failed:", e);
    }
  });
  return new NextResponse(null, { status: 200 });
}
