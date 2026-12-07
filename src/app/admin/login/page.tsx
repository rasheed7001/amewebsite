import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui";
import { isAdmin } from "@/lib/admin";
import { ActionForm } from "../ActionForm";
import { login } from "../actions";
import styles from "../admin.module.css";

export const metadata: Metadata = { title: "Admin sign in", robots: { index: false, follow: false } };

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <main className={styles.loginWrap}>
      <div className={styles.loginCard}>
        <Logo size={96} priority />
        <h1 className={styles.h1} style={{ fontSize: 28 }}>
          Admin sign in
        </h1>
        <ActionForm action={login} submitLabel="Sign in" pendingLabel="Signing in…">
          <label className={styles.field}>
            Password
            <input type="password" name="password" autoComplete="current-password" required autoFocus />
          </label>
        </ActionForm>
      </div>
    </main>
  );
}
