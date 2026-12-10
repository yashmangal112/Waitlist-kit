"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DailyChart } from "./Chart";
import { CopyButton } from "./Copy";
import { KeyGate } from "./KeyGate";
import { useKey } from "./useKey";
import { ApiFail, api, downloadFile } from "@/lib/clientApi";

type Mode = "live" | "test";
type Project = {
  role: "admin" | "read";
  project: { id: string; name: string; publicKeys: { test: string; live: string }; allowedOrigins: string[]; hasReadKey: boolean; createdAt: string };
  totals: { test: number; live: number };
};
type Signup = { id: string; email: string; origin: string | null; metadata: Record<string, unknown> | null; createdAt: string };
type Stats = { total: number; last24h: number; last7d: number; daily: { date: string; count: number }[]; origins: { origin: string; count: number }[] };
type Reveal = { title: string; note: string; items: { label: string; value: string }[] } | null;

const fmt = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function Dashboard({ mode }: { mode: Mode }) {
  const { key, ready, remembered, setKey, clear } = useKey();
  const [project, setProject] = useState<Project | null>(null);
  const [gateMessage, setGateMessage] = useState<string | undefined>();

  const loadProject = useCallback(async (k: string) => {
    try {
      setProject(await api<Project>(k, "/projects/me"));
    } catch (e) {
      if (e instanceof ApiFail && e.status === 401) {
        clear();
        setGateMessage("That key isn't valid anymore. It may have been rotated. Paste the current one, or recover your project.");
      } else {
        setGateMessage(e instanceof Error ? e.message : "Something went wrong.");
      }
    }
  }, [clear]);

  useEffect(() => {
    if (key) loadProject(key);
    else setProject(null);
  }, [key, loadProject]);

  if (!ready) return null;
  if (!key) return <KeyGate message={gateMessage} onSubmit={(k, r) => { setGateMessage(undefined); setKey(k, r); }} />;
  if (!project) return <div className="wrap"><p className="empty">Loading your project…</p></div>;

  return (
    <Panel
      mode={mode}
      keyValue={key}
      project={project}
      remembered={remembered}
      reloadProject={() => loadProject(key)}
      onNewSecret={(k) => setKey(k, remembered)}
      onSignOut={clear}
    />
  );
}

function Panel(props: {
  mode: Mode;
  keyValue: string;
  project: Project;
  remembered: boolean;
  reloadProject: () => void;
  onNewSecret: (k: string) => void;
  onSignOut: () => void;
}) {
  const { mode, keyValue: key, project, reloadProject } = props;
  const isAdmin = project.role === "admin";
  const [tab, setTab] = useState<"signups" | "settings">("signups");
  const [stats, setStats] = useState<Stats | null>(null);
  const [rows, setRows] = useState<Signup[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reveal, setReveal] = useState<Reveal>(null);
  const seq = useRef(0);

  const loadStats = useCallback(async () => {
    try { setStats(await api<Stats>(key, `/stats?mode=${mode}`)); } catch (e) { setError(msg(e)); }
  }, [key, mode]);

  const loadRows = useCallback(async (reset: boolean, from: string | null, query: string) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const p = new URLSearchParams({ mode, limit: "50" });
      if (from) p.set("cursor", from);
      if (query) p.set("q", query);
      const r = await api<{ signups: Signup[]; nextCursor: string | null }>(key, `/signups?${p}`);
      if (mine !== seq.current) return;
      setRows((prev) => (reset ? r.signups : [...prev, ...r.signups]));
      setCursor(r.nextCursor);
      setError(null);
    } catch (e) {
      if (mine === seq.current) setError(msg(e));
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [key, mode]);

  useEffect(() => { loadStats(); }, [loadStats]);
  useEffect(() => {
    const t = setTimeout(() => loadRows(true, null, q.trim()), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [loadRows, q]);

  const refresh = () => { loadStats(); loadRows(true, null, q.trim()); };

  async function removeOne(s: Signup) {
    if (!confirm(`Delete ${s.email}? This can't be undone.`)) return;
    try {
      await api(key, `/signups/${s.id}`, { method: "DELETE" });
      setRows((r) => r.filter((x) => x.id !== s.id));
      loadStats();
    } catch (e) { setError(msg(e)); }
  }

  async function exportAs(format: "csv" | "json") {
    try { await downloadFile(key, `/signups.${format}?mode=${mode}`, `waitlist-${mode}-${new Date().toISOString().slice(0, 10)}.${format}`); }
    catch (e) { setError(msg(e)); }
  }

  const other: Mode = mode === "live" ? "test" : "live";

  return (
    <>
      <div className="dash-top">
        <div className="wrap">
          <div className="dash-title">
            <strong>{project.project.name}</strong>
            <span className={`badge ${mode}`}>{mode === "live" ? "Live data" : "Test data"}</span>
            {!isAdmin && <span className="badge">Read-only</span>}
          </div>
          <div className="row">
            <nav className="seg" aria-label="Data mode">
              <Link href="/dashboard/live" aria-current={mode === "live" ? "page" : undefined}>Live ({project.totals.live})</Link>
              <Link href="/dashboard/test" aria-current={mode === "test" ? "page" : undefined}>Test ({project.totals.test})</Link>
            </nav>
            <button className="btn quiet small" onClick={props.onSignOut}>Sign out</button>
          </div>
        </div>
      </div>

      <div className="wrap">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "signups"} onClick={() => setTab("signups")}>Signups</button>
          <button role="tab" aria-selected={tab === "settings"} onClick={() => setTab("settings")}>Keys and settings</button>
        </div>

        {error && <p className="notice" role="alert">{error}</p>}
        {reveal && <RevealPanel reveal={reveal} onClose={() => setReveal(null)} />}

        {tab === "signups" ? (
          <>
            <div className="stats">
              <div className="stat"><div className="n">{stats?.total ?? "–"}</div><div className="l">total {mode} signups</div></div>
              <div className="stat"><div className="n">{stats?.last24h ?? "–"}</div><div className="l">in the last 24 hours</div></div>
              <div className="stat"><div className="n">{stats?.last7d ?? "–"}</div><div className="l">in the last 7 days</div></div>
            </div>
            {stats && <DailyChart data={stats.daily} />}

            {stats && stats.origins.length > 0 && (
              <details style={{ margin: "1rem 0" }} open={mode === "live"}>
                <summary className="muted">Where signups came from ({stats.origins.length})</summary>
                <table style={{ maxWidth: 520, marginTop: "0.5rem" }}>
                  <tbody>
                    {stats.origins.map((o) => (<tr key={o.origin}><td>{o.origin}</td><td className="right num">{o.count}</td></tr>))}
                  </tbody>
                </table>
              </details>
            )}

            <div className="toolbar">
              <input className="field" type="search" placeholder="Search email or site" aria-label="Search signups" value={q} onChange={(e) => setQ(e.target.value)} />
              <span className="spacer" />
              <button className="btn quiet small" onClick={refresh}>Refresh</button>
              <button className="btn quiet small" onClick={() => exportAs("csv")}>Export CSV</button>
              <button className="btn quiet small" onClick={() => exportAs("json")}>Export JSON</button>
            </div>

            {rows.length === 0 && !loading ? (
              <div className="empty">
                <strong>{q ? "No matches" : `No ${mode} signups yet`}</strong>
                {q ? "Try a different search." : mode === "test"
                  ? <>Call <code>waitlist.join("user@example.com")</code> with your test key and it shows up here.</>
                  : <>Switch your site to the live key (<code>{project.project.publicKeys.live.slice(0, 16)}…</code>) and real signups will appear here.</>}
              </div>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead><tr><th>Email</th><th>Joined</th><th>From</th><th>Details</th>{isAdmin && <th aria-label="Actions" />}</tr></thead>
                  <tbody>
                    {rows.map((s) => (
                      <tr key={s.id}>
                        <td className="email">{s.email}</td>
                        <td className="num" style={{ whiteSpace: "nowrap" }}>{fmt(s.createdAt)}</td>
                        <td>{s.origin ?? <span className="muted">unknown</span>}</td>
                        <td className="mono small muted">{s.metadata ? JSON.stringify(s.metadata) : ""}</td>
                        {isAdmin && <td className="right"><button className="link-danger" onClick={() => removeOne(s)}>Delete</button></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {loading && <p className="muted small">Loading…</p>}
            {cursor && !loading && (
              <p style={{ marginTop: "1rem" }}><button className="btn quiet" onClick={() => loadRows(false, cursor, q.trim())}>Load more</button></p>
            )}
          </>
        ) : (
          <Settings
            {...props}
            isAdmin={isAdmin}
            setReveal={setReveal}
            setError={setError}
            afterChange={() => { reloadProject(); refresh(); }}
            other={other}
          />
        )}
      </div>
    </>
  );
}

function RevealPanel({ reveal, onClose }: { reveal: NonNullable<Reveal>; onClose: () => void }) {
  return (
    <div className="reveal" role="status">
      <strong>{reveal.title}</strong>
      <p className="small" style={{ marginBottom: "0.6rem" }}>{reveal.note}</p>
      {reveal.items.map((it) => (
        <div className="kv" key={it.label}>
          <span className="muted small">{it.label}</span>
          <span className="mono">{it.value}</span>
          <CopyButton value={it.value} />
        </div>
      ))}
      <button className="btn quiet small" onClick={onClose}>I've saved these</button>
    </div>
  );
}

function Settings(props: {
  mode: Mode; keyValue: string; project: Project; remembered: boolean; isAdmin: boolean; other: Mode;
  onNewSecret: (k: string) => void; setReveal: (r: Reveal) => void; setError: (e: string | null) => void; afterChange: () => void;
}) {
  const { keyValue: key, project, isAdmin, setReveal, setError, afterChange } = props;
  const p = project.project;
  const [origins, setOrigins] = useState(p.allowedOrigins.join(", "));
  const [busy, setBusy] = useState(false);

  // `reload: false` is for rotating the secret key: the new key re-triggers every load by itself,
  // and a refresh here would still use the old (now invalid) key and sign the user out.
  async function run<T>(fn: () => Promise<T>, then: (r: T) => void, opts: { reload?: boolean } = {}) {
    setBusy(true); setError(null);
    try { then(await fn()); if (opts.reload !== false) afterChange(); } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  }

  const snippet = `import { Waitlist } from "waitlist-kit";

const waitlist = new Waitlist({ key: "${p.publicKeys.test}" }); // test key: use live in production
await waitlist.join("user@example.com");`;

  return (
    <div>
      <section className="block">
        <h3>Public keys</h3>
        <p className="muted small">Safe to put in your website code. The test key keeps signups in a separate list, so you can try things with fake emails.</p>
        <div className="kv"><span className="muted small">Test</span><span className="mono small">{p.publicKeys.test}</span><CopyButton value={p.publicKeys.test} /></div>
        <div className="kv"><span className="muted small">Live</span><span className="mono small">{p.publicKeys.live}</span><CopyButton value={p.publicKeys.live} /></div>
        <p className="muted small">Secret key: stored only as a hash, so it can't be shown again. You are signed in with it.</p>
        <pre className="code" style={{ marginTop: "1rem" }}>{snippet}</pre>
      </section>

      {isAdmin && (
        <section className="block">
          <h3>Allowed sites for the live key</h3>
          <p className="muted small">Comma-separated, like <code>https://mysite.com, https://www.mysite.com</code>. Leave empty to accept signups from any site. Browsers are checked; this is not a defence against scripts that fake the header.</p>
          <div className="row">
            <input className="field mono" style={{ maxWidth: 480 }} value={origins} onChange={(e) => setOrigins(e.target.value)} placeholder="https://mysite.com" aria-label="Allowed origins" />
            <button className="btn" disabled={busy} onClick={() => run(
              () => api(key, "/projects/me", { method: "PATCH", body: { allowedOrigins: origins.split(",").map((s) => s.trim()).filter(Boolean) } }),
              () => setReveal({ title: "Allowed sites saved", note: origins.trim() ? "Only these sites can add live signups from a browser." : "Any site can add live signups.", items: [] }),
            )}>Save sites</button>
          </div>
        </section>
      )}

      {isAdmin && (
        <section className="block">
          <h3>Read-only key</h3>
          <p className="muted small">Lets a teammate or a spreadsheet view and export signups without being able to change or delete anything. {p.hasReadKey ? "One exists; creating a new one replaces it." : "None created yet."}</p>
          <div className="row">
            <button className="btn quiet" disabled={busy} onClick={() => run(
              () => api<{ readOnly: string }>(key, "/keys/rotate", { method: "POST", body: { type: "readonly" } }),
              (r) => setReveal({
                title: "Read-only key created",
                note: "Shown once. Anyone with this link can see your signups.",
                items: [{ label: "Key", value: r.readOnly }, { label: "Link", value: `${location.origin}/dashboard/live#${r.readOnly}` }],
              }),
            )}>{p.hasReadKey ? "Replace read-only key" : "Create read-only key"}</button>
            {p.hasReadKey && (
              <button className="btn danger small" disabled={busy} onClick={() => confirm("Revoke the read-only key? Anyone using it loses access.") && run(
                () => api(key, "/keys/rotate", { method: "POST", body: { type: "readonly", revoke: true } }),
                () => setReveal({ title: "Read-only key revoked", note: "It no longer works.", items: [] }),
              )}>Revoke</button>
            )}
          </div>
        </section>
      )}

      {isAdmin && (
        <section className="block">
          <h3>Rotate keys</h3>
          <p className="muted small">Rotate the secret key if it may have leaked: the old one stops working immediately. Rotating public keys keeps the old ones working for 7 days so you can redeploy.</p>
          <div className="row">
            <button className="btn quiet" disabled={busy} onClick={() => confirm("Issue a new secret key? The current one stops working immediately.") && run(
              () => api<{ secret: string }>(key, "/keys/rotate", { method: "POST", body: { type: "secret" } }),
              (r) => {
                props.onNewSecret(r.secret);
                setReveal({ title: "New secret key", note: "The old one no longer works. Update WAITLIST_SECRET_KEY wherever you use it.", items: [{ label: "Secret", value: r.secret }] });
              },
              { reload: false },
            )}>Rotate secret key</button>
            <button className="btn quiet" disabled={busy} onClick={() => confirm("Issue new public keys? The old ones keep working for 7 days.") && run(
              () => api<{ publicTest: string; publicLive: string; graceDays: number }>(key, "/keys/rotate", { method: "POST", body: { type: "public" } }),
              (r) => setReveal({
                title: "New public keys",
                note: `Deploy these in your site. The previous keys keep working for ${r.graceDays} days.`,
                items: [{ label: "Test", value: r.publicTest }, { label: "Live", value: r.publicLive }],
              }),
            )}>Rotate public keys</button>
          </div>
        </section>
      )}

      {isAdmin && (
        <section className="block">
          <h3>Clear test data</h3>
          <p className="muted small">Deletes every signup made with the test key ({project.totals.test}). Live signups are never touched.</p>
          <button className="btn danger" disabled={busy || project.totals.test === 0} onClick={() => confirm("Delete all test signups?") && run(
            () => api<{ deleted: number }>(key, "/signups?mode=test", { method: "DELETE" }),
            (r) => setReveal({ title: "Test data cleared", note: `${r.deleted} test signup${r.deleted === 1 ? "" : "s"} deleted.`, items: [] }),
          )}>Clear test data</button>
        </section>
      )}
    </div>
  );
}

function msg(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}
