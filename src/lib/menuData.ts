import type { Diet } from "./menu";

/**
 * The restaurant's printed menu (December 2026), grouped as on the menu card.
 * Used to seed a new database and by the one-time menu update in db.ts.
 * After that, the menu is managed from Admin → Menu & prices.
 *
 * Items with two prices (Veg / Chicken, Mutton / Chicken) are split into
 * separate dishes so each has its own price and veg/egg/non-veg mark.
 * Items with a free choice at the same price (e.g. Rice / Noodles) stay as one
 * dish; the description asks the customer to say which in the kitchen note.
 */

type Row = [name: string, diet: Diet, price: number, description?: string];

const pick = (a: string, b: string) => `${a} or ${b}: mention which in the note for the kitchen.`;

export const MENU: { label: string; dishes: Row[] }[] = [
  {
    label: "Dosa",
    dishes: [
      ["Midnight Keema Dosa (Mutton)", "non", 349],
      ["Midnight Keema Dosa (Chicken)", "non", 259],
      ["Madurai Kari Dosa (Mutton)", "non", 339],
      ["Madurai Kari Dosa (Chicken)", "non", 239],
      ["Midnight Prawn Dosa", "non", 299],
      ["Midnight Masala Dosa / Spicy Kara Dosa", "veg", 169, pick("Masala dosa", "spicy kara dosa")],
      ["Plain Dosa", "veg", 119],
      ["Egg Dosa", "egg", 149],
      ["Dosa (Ghee / Podi / Onion)", "veg", 149, "Ghee, podi or onion: mention which in the note for the kitchen."],
      ["Dosa (Ghee & Podi)", "veg", 159],
      ["Dosa (Podi, Onion, Ghee)", "veg", 169],
      ["Roll Dosa Plain (3 Pcs)", "veg", 119],
      ["Roll Dosa (Ghee / Podi) (3 Pcs)", "veg", 129, pick("Ghee", "podi")],
      ["Roll Dosa (Ghee & Podi) (3 Pcs)", "veg", 149],
      ["Kal Dosa (2 Pcs)", "veg", 119],
      ["Kal Dosa - Egg (1 Pc)", "egg", 109],
      ["Uthappam", "veg", 119],
      ["Uthappam (Podi / Onion)", "veg", 129, pick("Podi", "onion")],
      ["Uthappam (Podi & Onion)", "veg", 139],
      ["Uthappam - Egg", "egg", 149],
      ["Uthappam (Egg & Podi)", "egg", 159],
      ["Uthappam (Egg, Podi, Onion)", "egg", 169],
    ],
  },
  {
    label: "Parotta",
    dishes: [
      ["Mutton Kothu Parotta", "non", 299],
      ["Chicken Kothu Parotta", "non", 259],
      ["Egg Kothu Parotta", "egg", 219],
      ["Veg Kothu Parotta", "veg", 199],
      ["Egg Parotta (1 Pc)", "egg", 99],
      ["Parotta (1 Pc)", "veg", 49],
      ["Chapathi (1 Pc)", "veg", 49],
    ],
  },
  {
    label: "Idly",
    dishes: [
      ["Madurai Mutton Kothu Idly", "non", 299],
      ["Chicken Kothu Idly", "non", 259],
      ["Ghee Podi Idly", "veg", 159],
      ["Idly Set (3 Pcs)", "veg", 99],
      ["Idly (1 Pc)", "veg", 29],
    ],
  },
  {
    label: "Idiyappam",
    dishes: [
      ["Idiyappam Mutton Kothu", "non", 299],
      ["Idiyappam Chicken Kothu", "non", 259],
      ["Idiyappam Egg Kothu", "egg", 219],
      ["Idiyappam Veg Kothu", "veg", 199],
      ["Idiyappam Set (3 Pcs)", "veg", 99],
    ],
  },
  {
    label: "Chicken",
    dishes: [
      ["Midnight Spl. Chicken", "non", 339],
      ["Chicken 65 (With Bone)", "non", 339],
      ["Special Chicken 65 (Boneless)", "non", 359],
      ["Curry Leaf Chicken Fry", "non", 339],
      ["Chicken Curry", "non", 339],
      ["Pepper Chicken Masala", "non", 339],
      ["Spicy Amaravathi Chicken", "non", 339],
      ["Andhra Chilli Chicken", "non", 339],
      ["Pallipalayam Chicken", "non", 339],
      ["Chindamani Chicken (Boneless)", "non", 339],
      ["Kadai 65 / Kadai Masala (1 Pc)", "non", 149, pick("Kadai 65", "kadai masala")],
    ],
  },
  {
    label: "Mutton",
    dishes: [
      ["Mutton Nalli (Curry / Fry)", "non", 379, pick("Curry", "fry")],
      ["Mutton Chukka Varuval", "non", 379],
      ["Chef's Special Mutton Chukka", "non", 419],
      ["Special Mutton Paya Gravy", "non", 379],
      ["Mutton Liver Fry", "non", 349],
    ],
  },
  {
    label: "Sea Food",
    dishes: [
      ["Tawa Fish Fry (Vanjaram)", "non", 379],
      ["Fish Curry", "non", 349],
      ["Fish Fingers", "non", 349],
      ["Prawn 65 / Prawn Masala", "non", 359, pick("Prawn 65", "prawn masala")],
      ["Nethili (Curry / Fry)", "non", 299, pick("Curry", "fry")],
      ["Squid Fry", "non", 349],
      ["Crab Lollipop", "non", 349],
    ],
  },
  {
    label: "Egg",
    dishes: [
      ["Double Omelette / Kalaki (2 Eggs)", "egg", 79, pick("Double omelette", "kalaki")],
      ["Egg Podimas (2 Eggs)", "egg", 89],
      ["Half Boil / Boiled (2 Eggs)", "egg", 69, pick("Half boil", "boiled")],
      ["Crispy Egg 65", "egg", 129],
      ["Egg Masala", "egg", 159],
      ["Spl. Egg Tawa Masala", "egg", 189],
      ["Masala Cheese Omelette (2 Eggs)", "egg", 149],
      ["Chicken Omelette (2 Eggs)", "non", 199],
      ["Chicken Cheese Omelette (2 Eggs)", "non", 219],
    ],
  },
  {
    label: "Veg Curry",
    dishes: [
      ["Vegetable Kurma", "veg", 219],
      ["Vada Curry", "veg", 249],
      ["Signature Garlic Curry (Poondu Kuzhambu)", "veg", 279],
      ["Rasam", "veg", 79],
    ],
  },
  {
    label: "Briyani",
    dishes: [
      ["Mutton Briyani", "non", 349],
      ["Chicken Briyani", "non", 269],
      ["Chicken 65 Briyani", "non", 269],
      ["Egg Briyani", "egg", 199],
      ["Plain Briyani", "veg", 179],
    ],
  },
  {
    label: "Fried Rice & Noodles",
    dishes: [
      ["Veg Fried Rice / Noodles", "veg", 179, pick("Rice", "noodles")],
      ["Paneer Fried Rice / Noodles", "veg", 219, pick("Rice", "noodles")],
      ["Egg Fried Rice / Noodles", "egg", 199, pick("Rice", "noodles")],
      ["Chicken Fried Rice / Noodles", "non", 239, pick("Rice", "noodles")],
      ["Prawn Fried Rice / Noodles", "non", 269, pick("Rice", "noodles")],
      ["Mixed Fried Rice / Noodles", "non", 279, pick("Rice", "noodles")],
      ["Veg Schezwan Fried Rice / Noodles", "veg", 199, pick("Rice", "noodles")],
      ["Paneer Schezwan Fried Rice / Noodles", "veg", 239, pick("Rice", "noodles")],
      ["Egg Schezwan Fried Rice / Noodles", "egg", 229, pick("Rice", "noodles")],
      ["Chicken Schezwan Fried Rice / Noodles", "non", 259, pick("Rice", "noodles")],
      ["Prawn Schezwan Fried Rice / Noodles", "non", 289, pick("Rice", "noodles")],
      ["Mixed Schezwan Fried Rice / Noodles", "non", 299, pick("Rice", "noodles")],
    ],
  },
  {
    label: "Rice",
    dishes: [
      ["Steamed Rice", "veg", 129],
      ["Curd Rice", "veg", 159],
    ],
  },
  {
    label: "Chinese Starters - Non-Veg",
    dishes: [
      ["Honey Chicken", "non", 359],
      ["Dragon Chicken / Kung Pao Chicken", "non", 359, pick("Dragon chicken", "kung pao chicken")],
      ["Chicken Lollipop", "non", 349],
      ["Chilli Chicken Dry / Chicken Manchurian", "non", 339, pick("Chilli chicken dry", "chicken manchurian")],
      ["Crispy Lamb", "non", 399],
    ],
  },
  {
    label: "Chinese Starters - Veg",
    dishes: [
      ["Manchurian (Gobi / Mushroom)", "veg", 259, pick("Gobi", "mushroom")],
      ["Manchurian - Paneer", "veg", 299],
      ["Chilli (Gobi / Mushroom)", "veg", 259, pick("Gobi", "mushroom")],
      ["Chilli Paneer", "veg", 299],
      ["Crispy Gobi 65", "veg", 279],
      ["Paneer 65", "veg", 299],
    ],
  },
  {
    label: "Chinese Soup",
    dishes: [
      ["Hot and Sour Soup (Veg)", "veg", 149],
      ["Hot and Sour Soup (Chicken)", "non", 169],
      ["Manchow Soup (Veg)", "veg", 149],
      ["Manchow Soup (Chicken)", "non", 169],
      ["Clear Soup (Veg)", "veg", 129],
      ["Clear Soup (Chicken)", "non", 149],
      ["Lemon Coriander Soup (Veg)", "veg", 139],
      ["Lemon Coriander Soup (Chicken)", "non", 159],
    ],
  },
  {
    label: "Soup",
    dishes: [
      ["Mutton Bone Soup", "non", 169],
      ["Kozhi Milagu Rasam", "non", 149],
    ],
  },
];

/** Shown in "The midnight menu" on the homepage until changed in the admin. */
export const FEATURED = [
  "Midnight Keema Dosa (Mutton)",
  "Mutton Kothu Parotta",
  "Midnight Spl. Chicken",
  "Signature Garlic Curry (Poondu Kuzhambu)",
];

/**
 * Dishes from the first (Justdial-based) menu that carry on in the new one, so a
 * photo or description added in the admin is kept by the one-time update.
 */
export const CARRY_OVER: Record<string, string> = {
  "mutton-kothu": "Mutton Kothu Parotta",
  "chicken-kothu": "Chicken Kothu Parotta",
  "egg-kothu": "Egg Kothu Parotta",
  "veg-kothu": "Veg Kothu Parotta",
  "egg-paratha": "Egg Parotta (1 Pc)",
  "plain-biryani": "Plain Briyani",
  "veg-korma": "Vegetable Kurma",
  "poondu-kozhambu": "Signature Garlic Curry (Poondu Kuzhambu)",
  "keema-dosa": "Midnight Keema Dosa (Mutton)",
};

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "item";
