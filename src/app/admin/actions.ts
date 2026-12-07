"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { SESSION_COOKIE, SESSION_HOURS, checkPassword, createSession } from "@/lib/auth";
import type { Diet } from "@/lib/menu";
import {
  deleteBanner,
  deleteCategory,
  deleteDish,
  getBanner,
  getCategories,
  getDish,
  saveBanner,
  saveCategory,
  saveDish,
} from "@/lib/repo";
import { removeImage, saveImage } from "@/lib/uploads";

export type ActionState = { ok?: string; error?: string } | null;

/* ---------- Sign in / out ---------- */

const failures = new Map<string, { count: number; until: number }>();

export async function login(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const f = failures.get(ip);
  if (f && f.until > Date.now()) return { error: "Too many attempts. Try again in a few minutes." };

  if (!process.env.ADMIN_PASSWORD) return { error: "ADMIN_PASSWORD is not set on the server." };
  if (!(await checkPassword(String(form.get("password") ?? "")))) {
    const count = (f?.count ?? 0) + 1;
    failures.set(ip, { count, until: count >= 5 ? Date.now() + 10 * 60_000 : 0 });
    return { error: "Wrong password." };
  }
  failures.delete(ip);

  (await cookies()).set(SESSION_COOKIE, await createSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  redirect("/admin");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/admin/login");
}

/* ---------- Helpers ---------- */

const text = (form: FormData, key: string, max = 300) => String(form.get(key) ?? "").trim().slice(0, max);
const checked = (form: FormData, key: string) => form.get(key) === "on";
const int = (form: FormData, key: string) => {
  const v = text(form, key);
  if (v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : NaN;
};
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "item";

function refreshSite() {
  revalidatePath("/", "layout");
}

async function run(fn: () => Promise<string>): Promise<ActionState> {
  await requireAdmin();
  try {
    const ok = await fn();
    refreshSite();
    return { ok };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

/* ---------- Dishes ---------- */

export async function saveDishAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(async () => {
    const existingId = text(form, "id");
    const existing = existingId ? getDish(existingId) : null;
    if (existingId && !existing) throw new Error("That dish no longer exists.");

    const name = text(form, "name", 80);
    if (!name) throw new Error("Dish name is required.");
    const diet = text(form, "diet") as Diet;
    if (!["veg", "egg", "non"].includes(diet)) throw new Error("Choose veg, egg or non-veg.");
    const price = int(form, "price");
    if (Number.isNaN(price) || (price !== null && (price < 0 || price > 100000)))
      throw new Error("Price must be a whole number of rupees.");
    const category = text(form, "category") || null;
    if (category && !getCategories().some((c) => c.id === category)) throw new Error("Unknown category.");
    const sort = int(form, "sort") ?? existing?.sort ?? 0;
    if (Number.isNaN(sort)) throw new Error("Order must be a whole number.");

    let image = existing?.image ?? null;
    const uploaded = await saveImage(form.get("image"));
    if (uploaded || checked(form, "removeImage")) {
      await removeImage(image);
      image = uploaded;
    }

    let id = existing?.id;
    if (!id) {
      id = slug(name);
      for (let i = 2; getDish(id); i++) id = `${slug(name)}-${i}`;
    }

    saveDish(
      {
        id,
        name,
        category,
        diet,
        price,
        description: text(form, "description", 200),
        image,
        available: checked(form, "available"),
        featured: checked(form, "featured"),
        sort,
      },
      !existing,
    );
    return existing ? `Saved ${name}.` : `Added ${name}.`;
  });
}

export async function deleteDishAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(async () => {
    const dish = getDish(text(form, "id"));
    if (!dish) throw new Error("That dish no longer exists.");
    deleteDish(dish.id);
    await removeImage(dish.image);
    return `Deleted ${dish.name}.`;
  });
}

/* ---------- Categories ---------- */

export async function saveCategoryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(async () => {
    const label = text(form, "label", 40);
    if (!label) throw new Error("Category name is required.");
    const sort = int(form, "sort") ?? 0;
    if (Number.isNaN(sort)) throw new Error("Order must be a whole number.");
    const existingId = text(form, "id");
    const cats = getCategories();
    if (existingId) {
      if (!cats.some((c) => c.id === existingId)) throw new Error("That category no longer exists.");
      saveCategory({ id: existingId, label, sort }, false);
      return `Saved ${label}.`;
    }
    let id = slug(label);
    for (let i = 2; cats.some((c) => c.id === id); i++) id = `${slug(label)}-${i}`;
    saveCategory({ id, label, sort }, true);
    return `Added ${label}.`;
  });
}

export async function deleteCategoryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(async () => {
    deleteCategory(text(form, "id"));
    return "Category deleted. Its dishes are now uncategorised (hidden from the Order page).";
  });
}

/* ---------- Banners / offers ---------- */

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function saveBannerAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(async () => {
    const idRaw = int(form, "id");
    const existing = idRaw ? getBanner(idRaw) : null;
    if (idRaw && !existing) throw new Error("That banner no longer exists.");

    const title = text(form, "title", 90);
    if (!title) throw new Error("Offer title is required.");
    const ctaHref = text(form, "ctaHref", 300);
    if (ctaHref && !/^(\/(?!\/)|https:\/\/|#)/.test(ctaHref))
      throw new Error("Button link must start with / (a page on this site) or https://");
    const startsOn = text(form, "startsOn") || null;
    const endsOn = text(form, "endsOn") || null;
    if ((startsOn && !DATE.test(startsOn)) || (endsOn && !DATE.test(endsOn))) throw new Error("Invalid date.");
    if (startsOn && endsOn && endsOn < startsOn) throw new Error("End date is before the start date.");
    const sort = int(form, "sort") ?? existing?.sort ?? 0;
    if (Number.isNaN(sort)) throw new Error("Order must be a whole number.");

    let image = existing?.image ?? null;
    const uploaded = await saveImage(form.get("image"));
    if (uploaded || checked(form, "removeImage")) {
      await removeImage(image);
      image = uploaded;
    }

    saveBanner({
      id: existing?.id,
      title,
      subtitle: text(form, "subtitle", 200),
      image,
      ctaLabel: text(form, "ctaLabel", 40),
      ctaHref,
      active: checked(form, "active"),
      startsOn,
      endsOn,
      sort,
    });
    return existing ? `Saved “${title}”.` : `Added “${title}”.`;
  });
}

export async function deleteBannerAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(async () => {
    const b = getBanner(Number(text(form, "id")));
    if (!b) throw new Error("That banner no longer exists.");
    deleteBanner(b.id);
    await removeImage(b.image);
    return `Deleted “${b.title}”.`;
  });
}
