import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { logout } from "../actions";
import styles from "../admin.module.css";
import { AdminNav } from "./AdminNav";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className={styles.shell}>
      <aside className={styles.side}>
        <Link href="/admin" className={styles.brand}>
          <Logo size={44} />
          <span>
            Midnight Express
            <br />
            <span style={{ fontFamily: "var(--font-body)", fontSize: 12, fontWeight: 600, color: "var(--text-3)" }}>Admin</span>
          </span>
        </Link>
        <AdminNav />
        <div className={styles.sideFoot}>
          <Link href="/" target="_blank" className="subtle">
            View website ↗
          </Link>
          <form action={logout}>
            <button type="submit" className={styles.linkBtn}>
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
