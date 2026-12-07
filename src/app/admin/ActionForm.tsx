"use client";

import { useActionState } from "react";
import type { ActionState } from "./actions";
import styles from "./admin.module.css";

/** A form bound to a server action, with pending state and a result message. */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  pendingLabel = "Saving…",
  danger = false,
  confirm,
  className = "",
}: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  children?: React.ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  danger?: boolean;
  confirm?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form
      action={formAction}
      className={`${styles.form} ${className}`}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      <div className={styles.formFoot}>
        <button type="submit" className={`btn ${danger ? styles.dangerBtn : "btn-primary"}`} disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </button>
        {state?.ok && !pending && (
          <span role="status" className={styles.ok}>
            {state.ok}
          </span>
        )}
        {state?.error && !pending && (
          <span role="alert" className={styles.err}>
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}
