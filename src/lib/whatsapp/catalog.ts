import "server-only";
import { isOrderable, type Dish } from "../menu";
import { getDishes } from "../repo";
import { waConfig } from "./config";
import { graphRequest } from "./graph";

/**
 * Keeps the Meta (WhatsApp) catalog in step with the menu, using the catalog
 * items_batch API. Each dish's id is its SKU / retailer_id, so the cart a
 * customer sends from WhatsApp maps straight back to our dishes.
 * Dishes without a photo get a generated 1080×1080 card (/api/catalog-image).
 */

const BATCH = 1000; // Meta accepts up to 5000 requests per call

function item(d: Dish) {
  const c = waConfig();
  const orderable = isOrderable(d);
  return {
    id: d.id,
    title: d.name.slice(0, 200),
    description: (d.description || `${d.name} from ${c.businessName}`).slice(0, 9999),
    availability: orderable ? "in stock" : "out of stock",
    condition: "new",
    price: `${(d.price ?? 0).toFixed(2)} ${c.currency}`,
    link: `${c.siteUrl}/order`,
    // Real photo if uploaded; otherwise a generated 1080×1080 card for this dish
    // (Meta needs ≥500×500 and distinct images). ?v changes when the card would.
    image_link:
      d.image && /^https:\/\//.test(d.image)
        ? d.image
        : `${c.siteUrl}/api/catalog-image/${d.id}?v=${encodeURIComponent(`${d.price ?? ""}-${d.diet}-${d.name}`.slice(0, 80))}`,
    brand: c.businessName,
    ...(d.stock !== null ? { inventory: Math.max(0, d.stock) } : {}),
  };
}

export interface SyncResult {
  ok: boolean;
  sent: number;
  handles: string[];
  error?: string;
}

/**
 * Upserts the given dishes (or the whole menu) and deletes removed ones.
 * Unpriced or hidden dishes are kept but marked out of stock.
 */
export async function syncCatalog(opts: { ids?: string[]; deleteIds?: string[] } = {}): Promise<SyncResult> {
  const c = waConfig();
  if (!c.catalogId || !c.token) return { ok: false, sent: 0, handles: [], error: "WA_CATALOG_ID / WA_TOKEN not set" };

  const all = await getDishes();
  const dishes = opts.ids ? all.filter((d) => opts.ids!.includes(d.id)) : all;
  const requests = [
    ...dishes.filter((d) => d.price !== null).map((d) => ({ method: "UPDATE", data: item(d) })),
    ...(opts.deleteIds ?? []).map((id) => ({ method: "DELETE", data: { id } })),
  ];
  if (!requests.length) return { ok: true, sent: 0, handles: [] };

  const handles: string[] = [];
  for (let i = 0; i < requests.length; i += BATCH) {
    const { ok, data } = await graphRequest(`${c.catalogId}/items_batch`, {
      item_type: "PRODUCT_ITEM",
      allow_upsert: true,
      requests: requests.slice(i, i + BATCH),
    });
    if (!ok) {
      const msg = ((data.error as { message?: string }) ?? {}).message ?? "catalog sync failed";
      return { ok: false, sent: i, handles, error: msg };
    }
    handles.push(...((data.handles as string[]) ?? []));
  }
  return { ok: true, sent: requests.length, handles };
}

/** Fire-and-forget sync after an admin edit; never throws. */
export async function syncCatalogQuietly(opts: Parameters<typeof syncCatalog>[0]) {
  if (!waConfig().catalogId) return;
  try {
    const r = await syncCatalog(opts);
    if (!r.ok) console.error("[whatsapp] catalog sync failed:", r.error);
  } catch (e) {
    console.error("[whatsapp] catalog sync failed:", e);
  }
}
