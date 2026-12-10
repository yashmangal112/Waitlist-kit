import Link from "next/link";
import { SITE_NAME } from "@/lib/config";

export default function Home() {
  return (
    <>
      <div className="wrap">
        <section className="hero">
          <div>
            <h1>Add a waitlist to your site in three lines.</h1>
            <p className="lead">
              Install the package, paste a key, and every signup lands on one page you can search and export.
              No backend to build and no mail service to set up.
            </p>
            <div className="actions">
              <a className="btn" href="#keys">Get your keys</a>
              <Link className="btn quiet" href="/docs">Read the docs</Link>
            </div>
          </div>
          <div className="ticket" role="img" aria-label="Code that joins an email to the waitlist and returns the person's position in line">
            <div className="stub">
              <div className="place">No. 42</div>
              <span>their place in line</span>
            </div>
            <pre>{`import { Waitlist } from "waitlist-kit";

const waitlist = new Waitlist({
  key: "wl_pk_live_…",
});

const { position } = await waitlist.join(email);
`}<span className="tk-c">{`// position → 42`}</span></pre>
          </div>
        </section>
      </div>

      <div className="wrap">
        <section className="section" id="keys">
          <h2>Get your keys</h2>
          <div>
            <p>Run this once in your project folder. It needs no account and no sign-up form.</p>
            <pre className="code">npx waitlist-kit init</pre>
            <p>
              You get a test key and a live key for your website, plus a secret key for viewing your data. The CLI saves
              them to <code>.env.local</code> and adds that file to <code>.gitignore</code>, so the secret never gets committed.
              It also prints a recovery code. Keep that one in a password manager.
            </p>
          </div>
        </section>

        <section className="section">
          <h2>Add it to your site</h2>
          <div>
            <pre className="code">{`npm install waitlist-kit`}</pre>
            <pre className="code">{`import { Waitlist } from "waitlist-kit";

const waitlist = new Waitlist({ key: process.env.NEXT_PUBLIC_WAITLIST_KEY! });

async function onSubmit(email: string) {
  const { position, alreadyJoined } = await waitlist.join(email);
  // show "You're #42" or "You're already on the list"
}`}</pre>
            <p>
              No bundler? Load it with a script tag and use <code>new WaitlistLib.Waitlist({"{ key }"})</code>. Joining twice with
              the same email is safe, and each call tells you the person's position.
            </p>
          </div>
        </section>

        <section className="section">
          <h2>Try it with the test key</h2>
          <div>
            <p>
              Start with <code>wl_pk_test_…</code>. Test signups go to their own list, so you can use fake addresses like{" "}
              <code>user@example.com</code> and check that everything works without touching real data. You can clear the test list
              whenever you like.
            </p>
            <p>
              When you're ready, swap in the live key. Live signups also record which site they came from, so you can see your
              production URL at work, and you can restrict the live key to your own domains.
            </p>
          </div>
        </section>

        <section className="section">
          <h2>See who joined</h2>
          <div>
            <p>Open your dashboard with the link <code>init</code> printed, or run <code>npx waitlist-kit dashboard</code> any time.</p>
            <pre className="code">{`https://${SITE_NAME}/dashboard/live#wl_sk_…`}</pre>
            <p>
              Your secret key sits after the <code>#</code>, and browsers never send that part to any server, so it stays out of
              logs and analytics. The page removes it from the address bar as soon as it loads. From there you can search signups,
              see a daily chart, export CSV or JSON, and create a read-only link for a teammate.
            </p>
            <p>Prefer the terminal? <code>npx waitlist-kit list</code> prints the same data.</p>
          </div>
        </section>

        <section className="section">
          <h2>If you lose a key</h2>
          <div>
            <p>
              Public keys aren't secret: <code>npx waitlist-kit keys</code> or the dashboard shows them again. A lost secret key is
              replaced using your recovery code, and if a key might have leaked you can rotate it in one click.
            </p>
            <p><Link href="/recover">Recover a project</Link></p>
          </div>
        </section>
      </div>
    </>
  );
}
