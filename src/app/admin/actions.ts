"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireAdmin, requireOwner } from "@/lib/admin";
import {
  MIN_PASSWORD,
  SESSION_COOKIE,
  SESSION_HOURS,
  checkLogin,
  createAdmin,
  createSession,
  deleteAdmin,
  endSession,
  listAdmins,
  setAdminActive,
  setPassword,
  verifyPassword,
} from "@/lib/auth";
import { sb } from "@/lib/supabase";
import type { Diet } from "@/lib/menu";
import {
  ORDER_STATUSES,
  confirmOrder,
  deleteBanner,
  deleteCategory,
  deleteDish,
  getBanner,
  getCategories,
  getDish,
  getOrder,
  saveBanner,
  saveCategory,
  saveDish,
  updateOrder,
  type OrderStatus,
} from "@/lib/repo";
import { removeImage, saveImage } from "@/lib/uploads";
import { notifyOrderStatus, sendStaffReply } from "@/lib/whatsapp/bot";
import { syncCatalog, syncCatalogQuietly } from "@/lib/whatsapp/catalog";
import { saveCustomer } from "@/lib/whatsapp/store";

export type ActionState = { ok?: string; error?: string } | null;

/* ---------- Sign in / out ---------- */

const failures = new Map<string, { count: number; until: number }>();

export async function login(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const key = `${ip}|${email}`;
  const f = failures.get(key) ?? failures.get(ip);
  if (f && f.until > Date.now()) return { error: "Too many attempts. Try again in a few minutes." };

  let admin;
  try {
    admin = await checkLogin(email, String(form.get("password") ?? "").slice(0, 200));
  } catch (e) {
    console.error("[admin] login failed:", e);
    return { error: "Couldn't sign in right now. Please try again." };
  }
  if (!admin) {
    for (const k of [key, ip]) {
      const c = (failures.get(k)?.count ?? 0) + 1;
      failures.set(k, { count: c, until: c >= (k === ip ? 20 : 5) ? Date.now() + 10 * 60_000 : 0 });
    }
    if (failures.size > 5000) failures.clear();
    return { error: "Wrong email or password." };
  }
  failures.delete(key);

  (await cookies()).set(SESSION_COOKIE, await createSession(admin.id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  redirect("/admin");
}

export async function logout() {
  const jar = await cookies();
  await endSession(jar.get(SESSION_COOKIE)?.value).catch(() => {});
  jar.delete(SESSION_COOKIE);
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
    const existing = existingId ? await getDish(existingId) : null;
    if (existingId && !existing) throw new Error("That dish no longer exists.");

    const name = text(form, "name", 80);
    if (!name) throw new Error("Dish name is required.");
    const diet = text(form, "diet") as Diet;
    if (!["veg", "egg", "non"].includes(diet)) throw new Error("Choose veg, egg or non-veg.");
    const price = int(form, "price");
    if (Number.isNaN(price) || (price !== null && (price < 0 || price > 100000)))
      throw new Error("Price must be a whole number of rupees.");
    const category = text(form, "category") || null;
    if (category && !(await getCategories()).some((c) => c.id === category)) throw new Error("Unknown category.");
    const sort = int(form, "sort") ?? existing?.sort ?? 0;
    if (Number.isNaN(sort)) throw new Error("Order must be a whole number.");
    const stock = int(form, "stock");
    if (Number.isNaN(stock) || (stock !== null && (stock < 0 || stock > 100000)))
      throw new Error("Stock must be a whole number, or empty for unlimited.");

    let image = existing?.image ?? null;
    const uploaded = await saveImage(form.get("image"));
    if (uploaded || checked(form, "removeImage")) {
      await removeImage(image);
      image = uploaded;
    }

    let id = existing?.id;
    if (!id) {
      id = slug(name);
      for (let i = 2; await getDish(id); i++) id = `${slug(name)}-${i}`;
    }

    await saveDish(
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
        stock,
      },
      !existing,
    );
    const savedId = id;
    after(() => syncCatalogQuietly({ ids: [savedId] }));
    return existing ? `Saved ${name}.` : `Added ${name}.`;
  });
}

export async function deleteDishAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(async () => {
    const dish = await getDish(text(form, "id"));
    if (!dish) throw new Error("That dish no longer exists.");
    await deleteDish(dish.id);
    await removeImage(dish.image);
    after(() => syncCatalogQuietly({ deleteIds: [dish.id] }));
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
    const cats = await getCategories();
    if (existingId) {
      if (!cats.some((c) => c.id === existingId)) throw new Error("That category no longer exists.");
      await saveCategory({ id: existingId, label, sort }, false);
      return `Saved ${label}.`;
    }
    let id = slug(label);
    for (let i = 2; cats.some((c) => c.id === id); i++) id = `${slug(label)}-${i}`;
    await saveCategory({ id, label, sort }, true);
    return `Added ${label}.`;
  });
}

export async function deleteCategoryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(async () => {
    await deleteCategory(text(form, "id"));
    return "Category deleted. Its dishes are now uncategorised (hidden from the Order page).";
  });
}

/* ---------- Banners / offers ---------- */

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function saveBannerAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(async () => {
    const idRaw = int(form, "id");
    const existing = idRaw ? await getBanner(idRaw) : null;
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

    await saveBanner({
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
    const b = await getBanner(Number(text(form, "id")));
    if (!b) throw new Error("That banner no longer exists.");
    await deleteBanner(b.id);
    await removeImage(b.image);
    return `Deleted “${b.title}”.`;
  });
}

/* ---------- Orders ---------- */

export async function updateOrderAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return run(async () => {
    const order = await getOrder(Number(text(form, "id")));
    if (!order) throw new Error("That order no longer exists.");
    const status = text(form, "status") as OrderStatus;
    if (!ORDER_STATUSES.includes(status)) throw new Error("Pick a valid status.");
    const tracking = text(form, "trackingUrl");
    if (tracking && !/^https?:\/\/\S+$/i.test(tracking)) throw new Error("Tracking link must start with http:// or https://");
    const paid = checked(form, "paid");

    // Confirming goes through the database function so stock is reduced exactly once.
    if (status === "confirmed" && order.status === "pending") {
      await confirmOrder(order.id, paid ? "paid" : undefined);
      const ids = order.items.map((i) => i.dish_id);
      if (ids.length) after(() => syncCatalogQuietly({ ids })); // WhatsApp catalog shows the new stock
    }
    const updated = await updateOrder(order.id, {
      status,
      tracking_url: tracking || null,
      ...(paid && order.paymentStatus !== "paid" ? { payment_status: "paid" } : {}),
    });
    // Tell WhatsApp customers when their order moves on.
    if (updated && updated.source !== "website" && updated.status !== order.status) {
      after(() => notifyOrderStatus(updated).catch((e) => console.error("[whatsapp] status message failed:", e)));
    }
    return `Order ${order.number} saved${updated && updated.source !== "website" && updated.status !== order.status ? "; customer notified on WhatsApp" : ""}.`;
  });
}

/* ---------- Team (admin accounts) ---------- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function checkNewPassword(pw: string, confirm: string) {
  if (pw.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters for the password.`);
  if (pw.length > 200) throw new Error("That password is too long.");
  if (pw !== confirm) throw new Error("The two passwords don't match.");
}

async function runAdmin(fn: () => Promise<string>): Promise<ActionState> {
  try {
    return { ok: await fn() };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e; // let redirect() through
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

export async function changePasswordAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  return runAdmin(async () => {
    const { data } = await sb().from("admin_users").select("password_hash").eq("id", me.id).single();
    if (!data || !(await verifyPassword(String(form.get("current") ?? ""), data.password_hash as string)))
      throw new Error("Your current password is wrong.");
    const pw = String(form.get("password") ?? "");
    checkNewPassword(pw, String(form.get("confirm") ?? ""));
    await setPassword(me.id, pw, (await cookies()).get(SESSION_COOKIE)?.value);
    return "Password changed. Other devices have been signed out.";
  });
}

export async function addAdminAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return runAdmin(async () => {
    await requireOwner();
    const email = text(form, "email", 200).toLowerCase();
    if (!EMAIL.test(email)) throw new Error("Enter a valid email address.");
    const pw = String(form.get("password") ?? "");
    checkNewPassword(pw, String(form.get("confirm") ?? ""));
    const role = text(form, "role") === "owner" ? "owner" : "staff";
    await createAdmin({ email, name: text(form, "name", 80), password: pw, role });
    revalidatePath("/admin/team");
    return `Added ${email}. Share the password with them privately.`;
  });
}

export async function setAdminActiveAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return runAdmin(async () => {
    const me = await requireOwner();
    const id = Number(text(form, "id"));
    if (id === me.id) throw new Error("You can't turn off your own account.");
    const active = text(form, "active") === "true";
    if (!active) await ensureAnotherOwner(id);
    await setAdminActive(id, active);
    revalidatePath("/admin/team");
    return active ? "Account turned on." : "Account turned off and signed out.";
  });
}

export async function deleteAdminAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return runAdmin(async () => {
    const me = await requireOwner();
    const id = Number(text(form, "id"));
    if (id === me.id) throw new Error("You can't remove your own account.");
    await ensureAnotherOwner(id);
    await deleteAdmin(id);
    revalidatePath("/admin/team");
    return "Admin removed.";
  });
}

/** Never leave the business without an active owner. */
async function ensureAnotherOwner(removingId: number) {
  const owners = (await listAdmins()).filter((a) => a.role === "owner" && a.active && a.id !== removingId);
  if (!owners.length) throw new Error("Keep at least one active owner.");
}

/* ---------- WhatsApp ---------- */

export async function syncCatalogAction(_prev: ActionState, _form: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    const r = await syncCatalog();
    if (!r.ok) return { error: `Catalog sync failed: ${r.error}` };
    return { ok: `Sent ${r.sent} dishes to the WhatsApp catalog.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Catalog sync failed." };
  }
}

export async function staffReplyAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    const body = text(form, "text", 1000);
    if (!body) return { error: "Type a message first." };
    await sendStaffReply(Number(text(form, "customerId")), body);
    revalidatePath("/admin/whatsapp");
    return { ok: "Sent." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't send." };
  }
}

export async function setHandledAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  await saveCustomer(Number(text(form, "customerId")), { needsHuman: text(form, "needsHuman") === "true" });
  revalidatePath("/admin/whatsapp");
  return { ok: "Updated." };
}
