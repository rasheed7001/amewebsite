import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin";
import { MIN_PASSWORD, listAdmins } from "@/lib/auth";
import { ActionForm } from "../../ActionForm";
import { addAdminAction, changePasswordAction, deleteAdminAction, setAdminActiveAction } from "../../actions";
import styles from "../../admin.module.css";

export const metadata: Metadata = { title: "Team & password" };

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Never";

export default async function TeamPage() {
  const me = await requireAdmin();
  const admins = me.role === "owner" ? await listAdmins() : [];

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.h1}>Team & password</h1>
          <p className={styles.lede}>
            Signed in as {me.name || me.email} ({me.role}).
          </p>
        </div>
      </div>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Change your password</h2>
        </div>
        <ActionForm action={changePasswordAction} submitLabel="Change password" pendingLabel="Saving…">
          <label className={styles.field}>
            Current password
            <input type="password" name="current" autoComplete="current-password" required maxLength={200} />
          </label>
          <label className={styles.field}>
            New password
            <input type="password" name="password" autoComplete="new-password" required minLength={MIN_PASSWORD} maxLength={200} />
          </label>
          <label className={styles.field}>
            New password again
            <input type="password" name="confirm" autoComplete="new-password" required minLength={MIN_PASSWORD} maxLength={200} />
          </label>
        </ActionForm>
      </section>

      {me.role === "owner" && (
        <>
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>Admins</h2>
            </div>
            <div className={styles.items}>
              {admins.map((a) => (
                <details key={a.id} className={styles.item}>
                  <summary className={styles.itemSummary} style={{ gridTemplateColumns: "1fr auto auto" }}>
                    <div className={styles.itemTitle}>
                      <span className={styles.itemName}>{a.name || a.email}</span>
                      <span className={styles.itemMeta}>
                        {a.email} · last sign-in {fmt(a.lastLoginAt)}
                      </span>
                    </div>
                    <div className={styles.pills}>
                      <span className={`${styles.pill} ${a.role === "owner" ? styles.pillAccent : ""}`}>{a.role}</span>
                      {!a.active && <span className={`${styles.pill} ${styles.pillOff}`}>Off</span>}
                      {a.id === me.id && <span className={`${styles.pill} ${styles.pillOn}`}>You</span>}
                    </div>
                    <span className={styles.chev} aria-hidden>
                      ›
                    </span>
                  </summary>
                  <div className={styles.itemBody}>
                    {a.id === me.id ? (
                      <p className="subtle" style={{ margin: 0 }}>
                        This is your account. Change your password above.
                      </p>
                    ) : (
                      <>
                        <ActionForm
                          action={setAdminActiveAction}
                          submitLabel={a.active ? "Turn off (signs them out)" : "Turn back on"}
                          pendingLabel="Saving…"
                          className={styles.inlineForm}
                        >
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="active" value={a.active ? "false" : "true"} />
                        </ActionForm>
                        <ActionForm
                          action={deleteAdminAction}
                          submitLabel="Remove admin"
                          pendingLabel="Removing…"
                          danger
                          confirm={`Remove ${a.email}? They will be signed out.`}
                          className={styles.inlineForm}
                        >
                          <input type="hidden" name="id" value={a.id} />
                        </ActionForm>
                      </>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>Add an admin</h2>
            </div>
            <ActionForm action={addAdminAction} submitLabel="Add admin" pendingLabel="Adding…">
              <label className={styles.field}>
                Name
                <input name="name" maxLength={80} placeholder="e.g. Ravi (night manager)" />
              </label>
              <label className={styles.field}>
                Email
                <input type="email" name="email" required maxLength={200} autoComplete="off" />
              </label>
              <label className={styles.field}>
                Role
                <select name="role" defaultValue="staff">
                  <option value="staff">Staff: menu, banners, orders</option>
                  <option value="owner">Owner: also manages admins</option>
                </select>
              </label>
              <label className={styles.field}>
                Password
                <input type="password" name="password" required minLength={MIN_PASSWORD} maxLength={200} autoComplete="new-password" />
              </label>
              <label className={styles.field}>
                Password again
                <input type="password" name="confirm" required minLength={MIN_PASSWORD} maxLength={200} autoComplete="new-password" />
              </label>
            </ActionForm>
          </section>
        </>
      )}
    </>
  );
}
