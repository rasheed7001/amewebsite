import type { Metadata } from "next";
import { waConfig, waReady, waStatus } from "@/lib/whatsapp/config";
import { getConversations } from "@/lib/whatsapp/store";
import { ActionForm } from "../../ActionForm";
import { setHandledAction, staffReplyAction, syncCatalogAction } from "../../actions";
import styles from "../../admin.module.css";

export const metadata: Metadata = { title: "WhatsApp" };

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";
const within24h = (iso: string | null) => !!iso && Date.now() - new Date(iso).getTime() < 24 * 3600_000;

export default async function WhatsAppAdminPage() {
  const cfg = waConfig();
  const status = waStatus();
  const ready = waReady(cfg);
  const conversations = ready ? await getConversations(30) : [];
  const waiting = conversations.filter((c) => c.needsHuman).length;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.h1}>WhatsApp</h1>
          <p className={styles.lede}>
            Customers order by chatting with your WhatsApp number. Orders appear under Orders with the channel “WhatsApp”.
            Payment: cash on delivery{cfg.enableCod ? "" : " (turned off: ENABLE_COD=false)"}.
          </p>
        </div>
      </div>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Setup</h2>
          <span className={styles.panelNote}>{ready ? "Bot is on" : "Bot is off: add the missing settings in hPanel"}</span>
        </div>
        <div className={styles.pills}>
          {Object.entries(status).map(([k, ok]) => (
            <span key={k} className={`${styles.pill} ${ok ? styles.pillOn : styles.pillOff}`}>
              {ok ? "✓" : "✗"} {k}
            </span>
          ))}
        </div>
        <p className="subtle" style={{ marginBottom: 0 }}>
          Webhook URL for Meta: <code>{cfg.siteUrl}/api/whatsapp/webhook</code>. Step-by-step guide: WHATSAPP_SETUP.md in the project.
        </p>
        {status.WA_CATALOG_ID && (
          <ActionForm action={syncCatalogAction} submitLabel="Sync menu to WhatsApp catalog" pendingLabel="Syncing…" className={styles.inlineForm} />
        )}
      </section>

      {ready && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Conversations</h2>
            <span className={styles.panelNote}>{waiting ? `${waiting} waiting for a person` : "Nobody waiting"} · reload to refresh</span>
          </div>
          {conversations.length === 0 ? (
            <p className="subtle" style={{ margin: 0 }}>
              No WhatsApp chats yet.
            </p>
          ) : (
            <div className={styles.items}>
              {conversations.map((c) => (
                <details key={c.id} className={styles.item} open={c.needsHuman}>
                  <summary className={styles.itemSummary} style={{ gridTemplateColumns: "1fr auto auto" }}>
                    <div className={styles.itemTitle}>
                      <span className={styles.itemName}>{c.name || `+${c.waId}`}</span>
                      <span className={styles.itemMeta}>
                        +{c.waId} · last message {fmt(c.lastInboundAt)}
                      </span>
                    </div>
                    <div className={styles.pills}>
                      {c.needsHuman && <span className={`${styles.pill} ${styles.pillAccent}`}>Wants a person</span>}
                      {Object.keys(c.data?.cart ?? {}).length > 0 && <span className={styles.pill}>Cart open</span>}
                    </div>
                    <span className={styles.chev} aria-hidden>
                      ›
                    </span>
                  </summary>
                  <div className={styles.itemBody}>
                    <div style={{ display: "grid", gap: 6, marginBottom: 14 }}>
                      {c.messages.map((m, i) => (
                        <div
                          key={i}
                          style={{
                            justifySelf: m.direction === "in" ? "start" : "end",
                            maxWidth: "75%",
                            whiteSpace: "pre-wrap",
                            padding: "8px 12px",
                            borderRadius: 12,
                            background: m.direction === "in" ? "var(--surface-2)" : "var(--surface-selected)",
                            fontSize: 14,
                          }}
                        >
                          {m.body}
                          <div className="subtle" style={{ fontSize: 11, marginTop: 4 }}>
                            {m.direction === "in" ? "Customer" : m.type === "staff" ? "Staff" : "Bot"} · {fmt(m.createdAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                    {within24h(c.lastInboundAt) ? (
                      <ActionForm action={staffReplyAction} submitLabel="Send reply" pendingLabel="Sending…">
                        <input type="hidden" name="customerId" value={c.id} />
                        <label className={`${styles.field} ${styles.wide}`}>
                          Reply as {cfg.businessName}
                          <textarea name="text" rows={2} maxLength={1000} required />
                        </label>
                      </ActionForm>
                    ) : (
                      <p className="subtle">
                        Their last message was over 24 hours ago, so WhatsApp only allows approved template messages. Call them on +{c.waId}.
                      </p>
                    )}
                    <ActionForm
                      action={setHandledAction}
                      submitLabel={c.needsHuman ? "Mark handled (bot takes over)" : "Hand to a person (pause bot replies)"}
                      pendingLabel="Saving…"
                      className={styles.inlineForm}
                    >
                      <input type="hidden" name="customerId" value={c.id} />
                      <input type="hidden" name="needsHuman" value={c.needsHuman ? "false" : "true"} />
                    </ActionForm>
                  </div>
                </details>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
