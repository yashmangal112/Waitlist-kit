# waitlist-kit

Add a waitlist to any website in three lines. Signups collect on one page you can search and export. No backend, no mail setup.

```bash
npx waitlist-kit init      # creates your keys, saves them to .env.local, prints your dashboard link
npm install waitlist-kit
```

```ts
import { Waitlist } from "waitlist-kit";

const waitlist = new Waitlist({ key: "wl_pk_test_…" }); // use wl_pk_live_… in production

const { position, alreadyJoined } = await waitlist.join("user@example.com");
// position → 42 (their place in line). Joining twice is safe.
```

Optional extra details per signup (up to 10 short values):

```ts
await waitlist.join(email, { source: "pricing page", plan: "pro" });
```

### Without a bundler

```html
<script src="https://unpkg.com/waitlist-kit"></script>
<script>
  const waitlist = new WaitlistLib.Waitlist({ key: "wl_pk_live_…" });
  waitlist.join("user@example.com").then((r) => console.log(r.position));
</script>
```

### React

```tsx
const waitlist = new Waitlist({ key: process.env.NEXT_PUBLIC_WAITLIST_KEY! });

function Form() {
  const [msg, setMsg] = useState("");
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      const email = new FormData(e.currentTarget).get("email") as string;
      try {
        const r = await waitlist.join(email);
        setMsg(r.alreadyJoined ? "You're already on the list." : `You're #${r.position}.`);
      } catch (err) {
        setMsg(err instanceof WaitlistError ? err.message : "Something went wrong.");
      }
    }}>
      <input name="email" type="email" required />
      <button>Join the waitlist</button>
      <p>{msg}</p>
    </form>
  );
}
```

## Test, then go live

| Key | Where signups go |
|---|---|
| `wl_pk_test_…` | a separate **test** list. Use fake emails like `user@example.com`; clear it any time |
| `wl_pk_live_…` | the **live** list, with the site each signup came from |

## See your signups

- Dashboard: `npx waitlist-kit dashboard` prints `https://<your-site>/dashboard/live#<secret key>`
- Terminal: `npx waitlist-kit list` (`--test`, `--csv`, `--json`), `npx waitlist-kit stats`
- Code (server-side only):

```ts
import { WaitlistAdmin } from "waitlist-kit/admin";

const admin = new WaitlistAdmin({ key: process.env.WAITLIST_SECRET_KEY! });
console.log(await admin.stats("live"));
for await (const s of admin.all("live")) console.log(s.email);
const csv = await admin.csv("live");
```

## CLI

```
npx waitlist-kit init [--name "My launch"] [--origins https://mysite.com]
npx waitlist-kit keys
npx waitlist-kit list [--test] [--limit 100] [--csv | --json]
npx waitlist-kit stats [--test]
npx waitlist-kit dashboard [--test]
npx waitlist-kit rotate secret|public|readonly
npx waitlist-kit recover <recovery-code>
```

Options: `--base-url <url>` (or `WAITLIST_BASE_URL`) to use a self-hosted server, `--key` to pass a secret key, `--env-file` to save keys somewhere other than `.env.local`.

## Keys

- **Public keys** (`wl_pk_…`) go in your website code. They can only add signups.
- **Secret key** (`wl_sk_…`) stays on your server and in `.env.local`. `Waitlist` refuses to accept it, so it can't end up in a browser by mistake.
- **Recovery code** (`wl_rc_…`): save it in a password manager. If you lose the secret key, `npx waitlist-kit recover <code>` issues a new one.

## Errors

`join` throws a `WaitlistError` with `.code`, `.message` and `.status`. Codes you may want to handle: `invalid_email`, `origin_not_allowed`, `rate_limited`, `network_error`.

## Self-hosting

The server is open source: <https://github.com/yashmangal112/waitlist-kit>. Point the client at it with `new Waitlist({ key, baseUrl: "https://waitlist.example.com" })`.

MIT licensed.
