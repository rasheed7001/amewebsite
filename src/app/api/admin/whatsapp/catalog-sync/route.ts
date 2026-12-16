import { NextResponse } from "next/server";
import { adminApiAllowed } from "@/lib/adminKey";
import { syncCatalog } from "@/lib/whatsapp/catalog";

/** POST: push the whole menu to the WhatsApp catalog. Header: x-admin-key. */
export async function POST(req: Request) {
  if (!(await adminApiAllowed(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const r = await syncCatalog();
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}
