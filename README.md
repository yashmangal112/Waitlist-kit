# waitlist-kit

A waitlist for any website, in three lines. Install the package, paste a key, and every signup lands on one page you can search and export. No backend to build, no mail service to set up.

This repo has everything in one place:

| Folder | What it is |
|---|---|
| `packages/sdk` | The npm package `waitlist-kit`: browser client, server client (`waitlist-kit/admin`) and the `npx waitlist-kit` CLI |
| `apps/web` | The website, the REST API (`/api/v1/*`) and the dashboard. One Next.js app on **one domain**: no separate `api.` subdomain |

```
Your website (browser)                      You (terminal / browser)
  new Waitlist({ key: wl_pk_... })            npx waitlist-kit init | list | rotate | recover
  waitlist.join(email)                        https://your-site/dashboard/live#wl_sk_...
          │                                              │
          └───────────────►  https://your-site/api/v1/*  ◄┘
                                      │
                                  Postgres
```

## How the keys work

| Key | Looks like | Lives in | Can do |
|---|---|---|---|
| Public test | `wl_pk_test_…` | your site's code | add signups to the **test** list |
| Public live | `wl_pk_live_…` | your site's code | add signups to the **live** list (and record which site they came from) |
| Secret | `wl_sk_…` | `.env.local`, server only | read, export, delete, rotate |
| Read-only | `wl_rk_…` | teammates, spreadsheets | view and export only |
| Recovery code | `wl_rc_…` | a password manager | issue a new secret key, once |

`npx waitlist-kit init` creates a project (no account, no email), saves the keys to `.env.local`, adds that file to `.gitignore`, and prints the recovery code. Only **hashes** of the secret, read-only and recovery keys are stored, so nobody (including you, the host) can read them back. Public keys are not secret and can be shown again at any time.

**Never lose access:**
- Lost a public key: `npx waitlist-kit keys` or the dashboard's Keys and settings tab shows it again.
- Lost the secret key: `npx waitlist-kit recover <recovery-code>` (or the `/recover` page) issues a new secret key and a new recovery code. A recovery code works once.
- Key leaked: rotate it. The secret key stops working immediately; rotated public keys keep working for 7 days so you can redeploy.

## Run it locally

Requirements: Node 18.18+ and a Postgres database.

```bash
npm install
cp apps/web/.env.example apps/web/.env.local
npm run db:init                      # neon db connected, schema ready uptodate.
npm run build:sdk                    # builds the CLI used below
npm run dev                          # http://localhost:3000
```

The tables are created automatically on the first request (or run `npm run db:init`).

In another terminal, in any folder (this is your "customer" project):

```bash
node /path/to/waitlist-kit/packages/sdk/dist/cli.js init --base-url http://localhost:3000
```

Open the dashboard link it prints. Then try the test key from code, or with curl:

```bash
curl -X POST http://localhost:3000/api/v1/join \
  -H "Authorization: Bearer wl_pk_test_…" -H "Content-Type: application/json" \
  -d '{"email":"user@example.com"}'
```

### Tests

```bash
npm test            # SDK unit tests (builds first)
npm run dev         # in one terminal…
npm run smoke       # …API end-to-end checks against http://localhost:3000 (BASE_URL=… to change)
```

## Make it yours (do this before publishing)

1. **Site name:** set `NEXT_PUBLIC_SITE_NAME` (shown in the UI) and `NEXT_PUBLIC_SITE_URL` (used in the dashboard links).
2. **SDK default server:** in `packages/sdk/src/http.ts` change `DEFAULT_BASE_URL` from `https://waitlist-kit.vercel.app` to your domain. This is what makes `new Waitlist({ key })` work with no extra config.
3. **Package name:** `waitlist-kit` was unclaimed on npm when this was generated (Dec 2026). Check again with `npm view waitlist-kit`, and rename in `packages/sdk/package.json` if it's taken (also update the `-w waitlist-kit` references in the root `package.json`).

## Deploy

**Vercel + Neon/Supabase (easiest)**
1. Create a Postgres database (Neon, Supabase, Railway…) and copy its connection string.
2. Import the repo in Vercel, set **Root Directory** to `apps/web`, and turn on "Include source files outside of the Root Directory".
3. Environment variables: `DATABASE_URL`, `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_SITE_URL`, and `DATABASE_POOL_MAX=2` (serverless). Use your provider's *pooled* connection string if it offers one.
4. Point your domain at it. That single domain serves the site, the dashboard and the API.

**Any server / VPS:** `npm install && npm run build && npm start` (set the same env vars; put it behind HTTPS).

**Publish the SDK**
```bash
cd packages/sdk
npm login
npm publish        # runs the tests and build first (prepublishOnly)
```

## Security notes

- The secret key is read from the **URL fragment** (`#wl_sk_…`). Browsers never send fragments to servers, so it stays out of logs, analytics and `Referer` headers. The dashboard removes it from the address bar on load and keeps it in `sessionStorage` (`localStorage` only if the user ticks "Remember"). Pages are served with `Referrer-Policy: no-referrer`.
- Only `POST /api/v1/join` sends CORS headers. All owner endpoints are same-origin only.
- "Allowed sites" on the live key is a **soft** control: it stops other websites' visitors from posting through your key in a browser, but anyone can fake an `Origin` header from a script. Rate limits (per IP and per project, stored in Postgres) cover the rest.
- CSV exports neutralise spreadsheet formulas (`=`, `+`, `-`, `@` prefixes), since emails are user-supplied.
- Behind a proxy, make sure `X-Forwarded-For` is set by your platform (Vercel does this), otherwise rate limits key off the wrong address.
- You are storing other people's visitors' email addresses. Add a privacy policy, and use the dashboard's delete button (or `DELETE /api/v1/signups/:id`) to honour removal requests.

## Known limits (good next steps)

- Exports are capped at 100,000 rows per request.
- No owner notifications by design. A webhook or email-on-signup would be a small addition to `app/api/v1/join/route.ts`.
- No bot protection (CAPTCHA/honeypot) on `/join` beyond rate limits.
- Recovery depends on the recovery code. If the secret key *and* the recovery code are both lost, the project can't be reclaimed. That's the price of not collecting emails.

## Project layout

```
apps/web
  db scripts      scripts/db-init.mjs, scripts/smoke.mjs
  src/lib         keys, auth, db, rate limiting, validation, csv, schema.mjs
  src/app/api/v1  projects, join, signups(.csv|.json), stats, keys/rotate, keys/recover
  src/app         landing, /docs, /dashboard/[live|test], /recover
packages/sdk
  src/index.ts    Waitlist (browser)         src/admin.ts  WaitlistAdmin (server)
  src/cli.ts      npx waitlist-kit …         test/         unit tests
```
