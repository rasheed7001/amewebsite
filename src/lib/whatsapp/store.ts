import "server-only";
import { BUSINESS_ID, must, sb } from "../supabase";

/** Conversation state kept per customer in wa_customers.state / state_data. */
export type BotState = "idle" | "awaiting_address" | "confirming";
export interface StateData {
  cart?: Record<string, number>; // sku → qty
  address?: string;
  location?: { latitude: number; longitude: number; name?: string; address?: string } | null;
  note?: string;
}

export interface Customer {
  id: number;
  phoneNumberId: string;
  waId: string;
  name: string | null;
  state: BotState;
  data: StateData;
  savedAddress: string | null;
  savedLocation: StateData["location"];
  needsHuman: boolean;
  lastInboundAt: string | null;
  lastWelcomeAt: string | null;
}

type Row = Record<string, unknown>;
const toCustomer = (r: Row): Customer => ({
  id: Number(r.id),
  phoneNumberId: r.phone_number_id as string,
  waId: r.wa_id as string,
  name: (r.name as string) ?? null,
  state: ((r.state as string) || "idle") as BotState,
  data: (r.state_data as StateData) ?? {},
  savedAddress: (r.saved_address as string) ?? null,
  savedLocation: (r.saved_location as StateData["location"]) ?? null,
  needsHuman: Boolean(r.needs_human),
  lastInboundAt: (r.last_inbound_at as string) ?? null,
  lastWelcomeAt: (r.last_welcome_at as string) ?? null,
});

/** Finds or creates the customer, refreshing their name and last-message time. */
export async function touchCustomer(phoneNumberId: string, waId: string, name: string | null): Promise<Customer> {
  const now = new Date().toISOString();
  const row = must(
    await sb()
      .from("wa_customers")
      .upsert(
        {
          business_id: BUSINESS_ID(),
          phone_number_id: phoneNumberId,
          wa_id: waId,
          ...(name ? { name } : {}),
          last_inbound_at: now,
          updated_at: now,
        },
        { onConflict: "phone_number_id,wa_id" },
      )
      .select("*")
      .single(),
    "Saving WhatsApp customer",
  );
  return toCustomer(row as Row);
}

export async function getCustomer(id: number): Promise<Customer | null> {
  const row = must(
    await sb().from("wa_customers").select("*").eq("business_id", BUSINESS_ID()).eq("id", id).maybeSingle(),
    "Loading WhatsApp customer",
  );
  return row ? toCustomer(row as Row) : null;
}

export async function saveCustomer(
  id: number,
  patch: Partial<{ state: BotState; data: StateData; savedAddress: string | null; savedLocation: StateData["location"]; needsHuman: boolean; lastWelcomeAt: string | null }>,
) {
  const row: Row = { updated_at: new Date().toISOString() };
  if (patch.state !== undefined) row.state = patch.state;
  if (patch.data !== undefined) row.state_data = patch.data;
  if (patch.savedAddress !== undefined) row.saved_address = patch.savedAddress;
  if (patch.savedLocation !== undefined) row.saved_location = patch.savedLocation;
  if (patch.needsHuman !== undefined) row.needs_human = patch.needsHuman;
  if (patch.lastWelcomeAt !== undefined) row.last_welcome_at = patch.lastWelcomeAt;
  must(await sb().from("wa_customers").update(row).eq("id", id), "Saving conversation");
}

/** Records a message id; false if it was already handled (Meta retries webhooks). */
export async function firstTimeSeen(messageId: string, phoneNumberId: string) {
  const { error } = await sb().from("wa_processed_messages").insert({ message_id: messageId, phone_number_id: phoneNumberId });
  if (!error) return true;
  if (error.code === "23505") return false;
  throw new Error(`Recording message: ${error.message}`);
}

export async function logMessage(customerId: number, direction: "in" | "out", type: string, body: string | null, waMessageId?: string) {
  const { error } = await sb()
    .from("wa_messages")
    .insert({ business_id: BUSINESS_ID(), customer_id: customerId, direction, type, body: body?.slice(0, 4000) ?? null, wa_message_id: waMessageId ?? null });
  if (error) console.error("[whatsapp] logging message failed:", error.message);
}

export async function saveStatus(s: {
  id: string;
  status: string;
  recipient_id?: string;
  timestamp?: string;
  errors?: { code?: number; title?: string; error_data?: { details?: string } }[];
}, phoneNumberId: string) {
  const e = s.errors?.[0];
  const { error } = await sb()
    .from("wa_message_statuses")
    .insert({
      message_id: s.id,
      phone_number_id: phoneNumberId,
      recipient_id: s.recipient_id ?? null,
      status: s.status,
      error_code: e?.code ?? null,
      error_title: e?.title ?? null,
      error_details: e?.error_data?.details ?? null,
      ts: s.timestamp ? new Date(Number(s.timestamp) * 1000).toISOString() : null,
    });
  if (error) console.error("[whatsapp] saving status failed:", error.message);
  if (s.status === "failed") console.error(`[whatsapp] message ${s.id} failed: ${e?.code ?? ""} ${e?.title ?? ""}`);
}

/* ---------- For the admin page ---------- */

export interface Conversation extends Customer {
  messages: { direction: "in" | "out"; type: string; body: string | null; createdAt: string }[];
}

export async function getConversations(limit = 30): Promise<Conversation[]> {
  const rows = must(
    await sb()
      .from("wa_customers")
      .select("*")
      .eq("business_id", BUSINESS_ID())
      .order("needs_human", { ascending: false })
      .order("last_inbound_at", { ascending: false, nullsFirst: false })
      .limit(limit),
    "Loading conversations",
  ) as Row[];
  const customers = (rows ?? []).map(toCustomer);
  if (!customers.length) return [];
  const msgs = must(
    await sb()
      .from("wa_messages")
      .select("customer_id,direction,type,body,created_at")
      .in("customer_id", customers.map((c) => c.id))
      .order("created_at", { ascending: false })
      .limit(limit * 12),
    "Loading messages",
  ) as Row[];
  return customers.map((c) => ({
    ...c,
    messages: (msgs ?? [])
      .filter((m) => Number(m.customer_id) === c.id)
      .slice(0, 12)
      .reverse()
      .map((m) => ({
        direction: m.direction as "in" | "out",
        type: m.type as string,
        body: (m.body as string) ?? null,
        createdAt: m.created_at as string,
      })),
  }));
}
