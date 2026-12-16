import { NextResponse } from "next/server";
import { adminApiAllowed } from "@/lib/adminKey";
import { getConversations } from "@/lib/whatsapp/store";

/** GET: recent WhatsApp conversations, customers waiting for staff first. Header: x-admin-key. */
export async function GET(req: Request) {
  if (!(await adminApiAllowed(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = Math.min(100, Math.max(1, Number(new URL(req.url).searchParams.get("limit")) || 30));
  return NextResponse.json({ conversations: await getConversations(limit) });
}
