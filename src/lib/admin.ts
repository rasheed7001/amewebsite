import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, getSessionAdmin, type AdminUser } from "./auth";

/** The signed-in admin for this request (looked up once per request). */
export const currentAdmin = cache(async (): Promise<AdminUser | null> =>
  getSessionAdmin((await cookies()).get(SESSION_COOKIE)?.value),
);

export async function isAdmin() {
  return (await currentAdmin()) !== null;
}

/** Call at the top of every admin page and server action. */
export async function requireAdmin(): Promise<AdminUser> {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/** For actions only owners may take (managing other admins). */
export async function requireOwner(): Promise<AdminUser> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") throw new Error("Only an owner can do that.");
  return admin;
}
