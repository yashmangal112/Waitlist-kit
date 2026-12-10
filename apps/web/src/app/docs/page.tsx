import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Docs" };

export default function Docs() {
  return (
    <div className="narrow" style={{ paddingBlock: "3rem" }}>
      <h1 style={{ fontSize: "2.6rem" }}>Docs</h1>
      <p className="muted" style={{ marginTop: "0.75rem" }}>Everything the package and the API at {SITE_NAME} do.</p>

      <h2 style={{ marginTop: "2.5rem" }}>Keys</h2>
      <div className="table-scroll"><table>
        <thead><tr><th>Key</th><th>Starts with</th><th>Where it goes</th><th>Can do</th></tr></thead>
        <tbody>
          <tr><td>Public test</td><td className="mono">wl_pk_test_</td><td>Your site's code</td><td>Add signups to the test list</td></tr>
          <tr><td>Public live</td><td className="mono">wl_pk_live_</td><td>Your site's code</td><td>Add signups to the live list</td></tr>
          <tr><td>Secret</td><td className="mono">wl_sk_</td><td>Server or CLI only</td><td>Everything: read, export, delete, rotate</td></tr>
          <tr><td>Read-only</td><td className="mono">wl_rk_</td><td>Teammates, spreadsheets</td><td>View and export</td></tr>
          <tr><td>Recovery code</td><td className="mono">wl_rc_</td><td>Password manager</td><td>Issue a new secret key, once</td></tr>
        </tbody>
      </table></div>
      <p className="small muted" style={{ marginTop: "0.75rem" }}>Only hashes of the secret, read-only and recovery keys are stored, so they can't be shown again.</p>

      <h2 style={{ marginTop: "2.5rem" }}>Browser client</h2>
      <pre className="code">{`import { Waitlist, WaitlistError } from "waitlist-kit";

const waitlist = new Waitlist({ key: "wl_pk_test_…" });

try {
  const { position, alreadyJoined, mode } = await waitlist.join("user@example.com", { source: "pricing page" });
} catch (err) {
  if (err instanceof WaitlistError) console.log(err.code, err.message);
}`}</pre>
      <p>Metadata is optional: up to 10 keys, with short string, number or boolean values.</p>

      <h2 style={{ marginTop: "2.5rem" }}>Server client</h2>
      <pre className="code">{`import { WaitlistAdmin } from "waitlist-kit/admin";

const admin = new WaitlistAdmin({ key: process.env.WAITLIST_SECRET_KEY! });
const stats = await admin.stats("live");
for await (const signup of admin.all("live")) console.log(signup.email);
const csv = await admin.csv("live");`}</pre>

      <h2 style={{ marginTop: "2.5rem" }}>Command line</h2>
      <div className="table-scroll"><table className="endpoints">
        <thead><tr><th>Command</th><th>What it does</th></tr></thead>
        <tbody>
          <tr><td>npx waitlist-kit init</td><td>Creates a project and saves keys to .env.local</td></tr>
          <tr><td>… keys</td><td>Shows your public test and live keys</td></tr>
          <tr><td>… list [--test] [--csv] [--json]</td><td>Prints signups</td></tr>
          <tr><td>… stats [--test]</td><td>Totals and top sites</td></tr>
          <tr><td>… dashboard [--test]</td><td>Prints your dashboard link</td></tr>
          <tr><td>… rotate secret|public|readonly</td><td>Replaces a key</td></tr>
          <tr><td>… recover &lt;code&gt;</td><td>New secret key from your recovery code</td></tr>
        </tbody>
      </table></div>

      <h2 style={{ marginTop: "2.5rem" }}>REST API</h2>
      <p>Base URL <code>https://{SITE_NAME}/api/v1</code>. Send keys as <code>Authorization: Bearer &lt;key&gt;</code>. Only <code>/join</code> can be called from other websites.</p>
      <div className="table-scroll"><table className="endpoints">
        <thead><tr><th>Endpoint</th><th>Key</th><th>What it does</th></tr></thead>
        <tbody>
          <tr><td>POST /projects</td><td>none</td><td>Create a project; returns all keys once</td></tr>
          <tr><td>POST /join</td><td>public</td><td>Body: email, optional metadata. Returns position</td></tr>
          <tr><td>GET /projects/me</td><td>secret, read</td><td>Project info, public keys, totals</td></tr>
          <tr><td>PATCH /projects/me</td><td>secret</td><td>Rename; set allowed origins</td></tr>
          <tr><td>GET /signups</td><td>secret, read</td><td>Query: mode, limit, cursor, q</td></tr>
          <tr><td>GET /signups.csv</td><td>secret, read</td><td>CSV export (?mode=live|test)</td></tr>
          <tr><td>GET /signups.json</td><td>secret, read</td><td>JSON export</td></tr>
          <tr><td>GET /stats</td><td>secret, read</td><td>Totals, 30-day chart data, top origins</td></tr>
          <tr><td>DELETE /signups/:id</td><td>secret</td><td>Delete one signup</td></tr>
          <tr><td>DELETE /signups?mode=test</td><td>secret</td><td>Clear the test list</td></tr>
          <tr><td>POST /keys/rotate</td><td>secret</td><td>Body: type = secret | public | readonly</td></tr>
          <tr><td>POST /keys/recover</td><td>recovery code</td><td>Issue a new secret key and recovery code</td></tr>
        </tbody>
      </table></div>
      <pre className="code" style={{ marginTop: "1rem" }}>{`curl -X POST https://${SITE_NAME}/api/v1/join \\
  -H "Authorization: Bearer wl_pk_test_…" \\
  -H "Content-Type: application/json" \\
  -d '{"email":"user@example.com"}'`}</pre>

      <h2 style={{ marginTop: "2.5rem" }}>Errors</h2>
      <p>Errors return <code>{`{ "error": { "code", "message" } }`}</code> with a matching HTTP status. Common codes:</p>
      <div className="table-scroll"><table className="endpoints">
        <tbody>
          <tr><td>invalid_email</td><td>The address isn't valid</td></tr>
          <tr><td>invalid_key</td><td>Unknown or rotated key</td></tr>
          <tr><td>secret_key_in_browser</td><td>A secret key was used where a public one belongs</td></tr>
          <tr><td>origin_not_allowed</td><td>The live key is restricted and this site isn't on the list</td></tr>
          <tr><td>rate_limited</td><td>Too many requests; see the Retry-After header</td></tr>
        </tbody>
      </table></div>
    </div>
  );
}
