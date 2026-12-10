"use client";
import Link from "next/link";
import { useState } from "react";
import { CopyButton } from "@/components/Copy";

type Recovered = { project: { name: string }; keys: { secret: string; recoveryCode: string; publicTest: string; publicLive: string } };

export default function RecoverPage() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Recovered | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/keys/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recoveryCode: code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Recovery failed.");
      setDone(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recovery failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="narrow" style={{ paddingBlock: "3rem" }}>
      <h1 style={{ fontSize: "2.4rem" }}>Recover your project</h1>
      {!done ? (
        <>
          <p className="muted" style={{ marginTop: "0.75rem" }}>
            Lost your secret key? Enter the recovery code you saved when you ran <code>init</code>. You'll get a new secret key and a new recovery code. The old ones stop working.
          </p>
          <p className="muted small">Lost your public test or live key? They aren't secret: run <code>npx waitlist-kit keys</code> or open Keys and settings in the dashboard.</p>
          <form onSubmit={submit}>
            <label htmlFor="rc" className="small muted">Recovery code</label>
            <input id="rc" className="field mono" value={code} onChange={(e) => setCode(e.target.value)} placeholder="wl_rc_xxxx-xxxx-xxxx-xxxx-xxxx-xxxx" autoComplete="off" spellCheck={false} style={{ margin: "0.3rem 0 0.75rem" }} />
            {error && <p className="notice" role="alert">{error}</p>}
            <button className="btn" disabled={busy || !code.trim()}>{busy ? "Recovering…" : "Recover project"}</button>
          </form>
        </>
      ) : (
        <>
          <p style={{ marginTop: "0.75rem" }}>Recovered <strong>{done.project.name}</strong>. Save both of these now; they are shown only once.</p>
          <div className="reveal">
            <div className="kv"><span className="muted small">Secret key</span><span className="mono small">{done.keys.secret}</span><CopyButton value={done.keys.secret} /></div>
            <div className="kv"><span className="muted small">Recovery code</span><span className="mono small">{done.keys.recoveryCode}</span><CopyButton value={done.keys.recoveryCode} /></div>
          </div>
          <p className="small muted">Update <code>WAITLIST_SECRET_KEY</code> in your <code>.env.local</code> with the new secret key. Your public keys are unchanged.</p>
          <p><Link className="btn" href={`/dashboard/live#${done.keys.secret}`}>Open dashboard</Link></p>
        </>
      )}
    </div>
  );
}
