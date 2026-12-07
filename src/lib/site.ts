/**
 * Restaurant facts and links used across the site.
 *
 * Values in [BRACKETS] are placeholders from the design document's
 * "Open items" list. Replace them here and every page picks them up.
 */
export const site = {
  name: "Alwarpet Midnight Express",
  shortName: "Midnight Express",
  tagline: "Authentic South Indian cuisine",
  foundedYear: "[YEAR]",

  hours: { label: "7 PM – 2 AM", long: "7:00 PM – 2:00 AM", days: "Every day" },

  // TODO confirm: listings also show +91 95661 88816 and +91 95000 98532.
  phone: "+91 44 2466 1841",
  phoneHref: "tel:+914424661841",

  // TODO confirm street number (listings give both 115 and 155 TTK Road).
  address: {
    lines: ["New No. 115 (Old No. 55), TTK Road", "Alwarpet, Chennai 600018", "Opposite Narada Gana Sabha"],
  },
  mapsUrl: "#visit", // [Open in Maps link]
  mapEmbedUrl: "", // [Map embed URL] — leave empty to show the placeholder box

  deliveryArea: "[DELIVERY AREA]",
  deliveryChargeLabel: "[FEE]",

  swiggyUrl: "#", // [Swiggy LINK]
  zomatoUrl: "#", // [Zomato LINK]
  instagram: "@alwarpetmidnightexpress",

  story: {
    headline: "[When the city slept, we started cooking.]",
    body: "[Two or three sentences in your own words: the year you opened, who started it, and why Alwarpet needed a kitchen that stays open till 2 AM.]",
  },
} as const;

/** True while a link is still a placeholder, so the UI can show "[LINK]". */
export const isPlaceholderLink = (href: string) => href === "#" || href === "";
