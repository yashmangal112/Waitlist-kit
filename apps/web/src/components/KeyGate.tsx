"use client";
import Link from "next/link";
import { useState } from "react";
import { isOwnerKey } from "./useKey";

export function KeyGate({ onSubmit, message }: { onSubmit: (key: string, remember: boolean) => void; message?: string }) {
  const [value, setValue] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="narrow" style={{ paddingBlock: "3rem" }}>
      <h1 style={{ fontSize: "2.2rem" }}>Open your dashboard</h1>
      <p className="muted" style={{ marginTop: "0.75rem" }}>
        Paste your secret key (<code>wl_sk_…</code>) or a read-only key (<code>wl_rk_…</code>). Easier: run{" "}
        <code>npx waitlist-kit dashboard</code> in your project and open the link it prints.
      </p>
      {message && <p className="notice" role="alert">{message}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const k = value.trim();
          if (!isOwnerKey(k)) {
            setError("That isn't a secret or read-only key. It should start with wl_sk_ or wl_rk_ (public keys can't open the dashboard).");
            return;
          }
          onSubmit(k, remember);
        }}
      >
        <label htmlFor="key" className="small muted">Secret or read-only key</label>
        <input
          id="key"
          className="field mono"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => { setValue(e.target.value); setError(null); }}
          placeholder="wl_sk_…"
          style={{ margin: "0.3rem 0 0.75rem" }}
        />
        {error && <p className="notice" role="alert">{error}</p>}
        <label className="check" style={{ marginBottom: "1rem" }}>
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Remember this key on this device
        </label>
        <button className="btn" type="submit">Open dashboard</button>
      </form>
      <p className="small muted" style={{ marginTop: "1.5rem" }}>
        Lost your secret key? <Link href="/recover">Recover it with your recovery code</Link>.
      </p>
    </div>
  );
}
