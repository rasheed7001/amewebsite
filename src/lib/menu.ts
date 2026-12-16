/** Menu types and helpers shared by server and browser code. Data lives in the database. */

export type Diet = "veg" | "egg" | "non";

export interface Category {
  id: string;
  label: string;
  sort: number;
}

export interface Dish {
  id: string;
  name: string;
  category: string | null;
  diet: Diet;
  /** Price in rupees; null while the price is still unknown. */
  price: number | null;
  description: string;
  /** Uploaded image URL (/media/...) or null for the placeholder. */
  image: string | null;
  available: boolean;
  featured: boolean;
  sort: number;
  /** Portions left; null = unlimited (not tracked). */
  stock: number | null;
}

/** A dish that can go in the cart. */
export type OrderableDish = Dish & { category: string; price: number };

export interface Banner {
  id: number;
  title: string;
  subtitle: string;
  image: string | null;
  ctaLabel: string;
  ctaHref: string;
  active: boolean;
  startsOn: string | null;
  endsOn: string | null;
  sort: number;
}

export const DIET: Record<Diet, { label: string; color: string }> = {
  veg: { label: "Veg", color: "#22C55E" },
  egg: { label: "Egg", color: "#FB923C" },
  non: { label: "Non-veg", color: "#EF4444" },
};

export const isOrderable = (d: Dish): d is OrderableDish =>
  d.available && d.category !== null && d.price !== null && (d.stock === null || d.stock > 0);

export const formatPrice = (price: number | null) => (price === null ? "[PRICE]" : `₹${price}`);
