/** Site interactions recorded for marketing analytics. Shared by browser and server. */
export const EVENT_TYPES = {
  page_view: "Page view",
  cta_order: "Order button click",
  banner_view: "Offer banner seen",
  banner_click: "Offer banner click",
  category_filter: "Menu category picked",
  add_to_cart: "Dish added",
  checkout_start: "Checkout opened",
  order_placed: "Order placed",
  delivery_app: "Swiggy / Zomato click",
  directions: "Directions / Maps click",
  call: "Phone number click",
  social: "Instagram click",
  whatsapp: "WhatsApp click",
} as const;

export type EventType = keyof typeof EVENT_TYPES;

export const isEventType = (t: unknown): t is EventType => typeof t === "string" && t in EVENT_TYPES;

export interface TrackPayload {
  type: EventType;
  path: string;
  target?: string;
  value?: number;
  visitor: string;
  session: string;
  referrer?: string;
  utm?: { source?: string; medium?: string; campaign?: string };
}
