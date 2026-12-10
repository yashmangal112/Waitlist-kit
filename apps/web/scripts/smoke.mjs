// End-to-end API check. Start the server first (npm run dev), then:  npm run smoke
// Usage: BASE_URL=http://localhost:3000 node scripts/smoke.mjs
import assert from "node:assert/strict";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const FAKE_IP = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

async function call(method, path, { key, body, headers = {} } = {}) {
  const res = await fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: {
      "x-forwarded-for": FAKE_IP,
      ...(body ? { "content-type": "application/json" } : {}),
      ...(key ? { authorization: `Bearer ${key}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

let passed = 0;
async function step(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { console.error(`FAIL  ${name}\n      ${e.message}`); process.exitCode = 1; throw e; }
}

console.log(`Smoke test against ${BASE}`);
let k; // keys

await step("create project returns all keys", async () => {
  const r = await call("POST", "/projects", { body: { name: "Smoke test" } });
  assert.equal(r.status, 201);
  k = r.data.keys;
  assert.match(k.publicTest, /^wl_pk_test_[a-f0-9]{32}$/);
  assert.match(k.publicLive, /^wl_pk_live_[a-f0-9]{32}$/);
  assert.match(k.secret, /^wl_sk_[a-f0-9]{48}$/);
  assert.match(k.recoveryCode, /^wl_rc_([a-f0-9]{4}-){5}[a-f0-9]{4}$/);
  assert.ok(r.data.dashboardUrl.endsWith(`/dashboard/live#${k.secret}`));
});

await step("join in test mode, then duplicate is idempotent", async () => {
  const a = await call("POST", "/join", { key: k.publicTest, body: { email: "User@Example.com", metadata: { plan: "pro" } } });
  assert.equal(a.status, 201);
  assert.deepEqual([a.data.alreadyJoined, a.data.position, a.data.mode], [false, 1, "test"]);
  const b = await call("POST", "/join", { key: k.publicTest, body: { email: "user@example.com" } });
  assert.equal(b.status, 200);
  assert.equal(b.data.alreadyJoined, true);
});

await step("bad input is rejected with clear errors", async () => {
  assert.equal((await call("POST", "/join", { key: k.publicTest, body: { email: "nope" } })).data.error.code, "invalid_email");
  assert.equal((await call("POST", "/join", { key: k.secret, body: { email: "a@b.co" } })).data.error.code, "secret_key_in_browser");
  assert.equal((await call("POST", "/join", { key: "wl_pk_live_" + "0".repeat(32), body: { email: "a@b.co" } })).status, 401);
  assert.equal((await call("POST", "/join", { key: k.publicTest, body: { email: "a@b.co", metadata: { x: { y: 1 } } } })).data.error.code, "invalid_metadata");
});

await step("preflight allows browsers; admin endpoints send no CORS headers", async () => {
  const p = await call("OPTIONS", "/join", { headers: { origin: "https://x.com", "access-control-request-method": "POST" } });
  assert.equal(p.status, 204);
  assert.equal(p.headers.get("access-control-allow-origin"), "*");
  const me = await call("GET", "/projects/me", { key: k.secret });
  assert.equal(me.status, 200);
  assert.equal(me.headers.get("access-control-allow-origin"), null);
  assert.equal(me.data.role, "admin");
  assert.equal(me.data.totals.test, 1);
});

await step("allowed origins are enforced for the live key only", async () => {
  const up = await call("PATCH", "/projects/me", { key: k.secret, body: { allowedOrigins: ["https://coolstartup.com/pricing"] } });
  assert.deepEqual(up.data.allowedOrigins, ["https://coolstartup.com"]);
  const bad = await call("POST", "/join", { key: k.publicLive, body: { email: "a@evil.com" }, headers: { origin: "https://evil.com" } });
  assert.equal(bad.status, 403);
  assert.equal(bad.data.error.code, "origin_not_allowed");
  const good = await call("POST", "/join", { key: k.publicLive, body: { email: "a@good.com" }, headers: { origin: "https://coolstartup.com" } });
  assert.equal(good.status, 201);
  const testOk = await call("POST", "/join", { key: k.publicTest, body: { email: "t@local.dev" }, headers: { origin: "http://localhost:5173" } });
  assert.equal(testOk.status, 201);
  await call("POST", "/join", { key: k.publicLive, body: { email: "=HYPERLINK@evil.com" }, headers: { origin: "https://coolstartup.com" } });
});

await step("list, search, pagination and stats", async () => {
  const all = await call("GET", "/signups?mode=live&limit=1", { key: k.secret });
  assert.equal(all.data.signups.length, 1);
  assert.ok(all.data.nextCursor);
  const page2 = await call("GET", `/signups?mode=live&limit=5&cursor=${all.data.nextCursor}`, { key: k.secret });
  assert.equal(page2.data.signups.length, 1);
  assert.equal(page2.data.nextCursor, null);
  const q = await call("GET", "/signups?mode=live&q=good.com", { key: k.secret });
  assert.deepEqual(q.data.signups.map((s) => s.email), ["a@good.com"]);
  assert.equal(q.data.signups[0].origin, "https://coolstartup.com");
  const stats = await call("GET", "/stats?mode=live", { key: k.secret });
  assert.equal(stats.data.total, 2);
  assert.equal(stats.data.daily.length, 30);
  assert.equal(stats.data.daily.at(-1).count, 2);
  assert.equal(stats.data.origins[0].origin, "https://coolstartup.com");
});

await step("CSV and JSON export (formula-safe)", async () => {
  const csv = await call("GET", "/signups.csv?mode=live", { key: k.secret });
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-type"), /text\/csv/);
  assert.match(csv.headers.get("content-disposition"), /waitlist-live-\d{4}-\d{2}-\d{2}\.csv/);
  assert.ok(csv.data.startsWith("email,joined_at,origin,metadata\n"));
  assert.ok(csv.data.includes("a@good.com"));
  assert.ok(csv.data.includes("'=hyperlink@evil.com"), "formula cells must be neutralised");
  const js = await call("GET", "/signups.json?mode=test", { key: k.secret });
  assert.equal(js.data.count, 2);
  assert.deepEqual(js.data.signups.find((s) => s.email === "user@example.com").metadata, { plan: "pro" });
});

let readKey;
await step("read-only key can read but not change anything", async () => {
  const r = await call("POST", "/keys/rotate", { key: k.secret, body: { type: "readonly" } });
  readKey = r.data.readOnly;
  assert.match(readKey, /^wl_rk_[a-f0-9]{48}$/);
  assert.equal((await call("GET", "/signups?mode=live", { key: readKey })).status, 200);
  assert.equal((await call("GET", "/signups.csv?mode=live", { key: readKey })).status, 200);
  assert.equal((await call("GET", "/projects/me", { key: readKey })).data.role, "read");
  assert.equal((await call("DELETE", "/signups?mode=test", { key: readKey })).status, 403);
  assert.equal((await call("POST", "/keys/rotate", { key: readKey, body: { type: "secret" } })).status, 403);
  assert.equal((await call("PATCH", "/projects/me", { key: readKey, body: { name: "x" } })).status, 403);
});

await step("delete one signup; bulk delete only for test data", async () => {
  const list = await call("GET", "/signups?mode=live", { key: k.secret });
  const id = list.data.signups[0].id;
  assert.equal((await call("DELETE", `/signups/${id}`, { key: k.secret })).status, 200);
  assert.equal((await call("DELETE", `/signups/${id}`, { key: k.secret })).status, 404);
  assert.equal((await call("DELETE", "/signups?mode=live", { key: k.secret })).data.error.code, "live_wipe_blocked");
  const t = await call("DELETE", "/signups?mode=test", { key: k.secret });
  assert.equal(t.data.deleted, 2);
  assert.equal((await call("GET", "/stats?mode=test", { key: k.secret })).data.total, 0);
});

await step("rotating public keys keeps the old ones alive for a grace period", async () => {
  const r = await call("POST", "/keys/rotate", { key: k.secret, body: { type: "public" } });
  assert.equal(r.data.graceDays, 7);
  assert.notEqual(r.data.publicLive, k.publicLive);
  assert.equal((await call("POST", "/join", { key: r.data.publicLive, body: { email: "new@key.com" }, headers: { origin: "https://coolstartup.com" } })).status, 201);
  assert.equal((await call("POST", "/join", { key: k.publicLive, body: { email: "old@key.com" }, headers: { origin: "https://coolstartup.com" } })).status, 201);
  k.publicLive = r.data.publicLive;
  k.publicTest = r.data.publicTest;
});

let oldSecret;
await step("rotating the secret key invalidates the old one at once", async () => {
  oldSecret = k.secret;
  const r = await call("POST", "/keys/rotate", { key: k.secret, body: { type: "secret" } });
  k.secret = r.data.secret;
  assert.equal((await call("GET", "/projects/me", { key: oldSecret })).status, 401);
  assert.equal((await call("GET", "/projects/me", { key: k.secret })).status, 200);
  assert.equal((await call("GET", "/projects/me", { key: readKey })).status, 200, "read-only key survives secret rotation");
});

await step("lost secret key: recovery code issues a new one, once", async () => {
  const code = k.recoveryCode;
  const r = await call("POST", "/keys/recover", { body: { recoveryCode: code.toUpperCase() } });
  assert.equal(r.status, 200);
  assert.notEqual(r.data.keys.secret, k.secret);
  assert.notEqual(r.data.keys.recoveryCode, code);
  assert.equal((await call("GET", "/projects/me", { key: k.secret })).status, 401);
  assert.equal((await call("GET", "/projects/me", { key: r.data.keys.secret })).status, 200);
  assert.equal((await call("POST", "/keys/recover", { body: { recoveryCode: code } })).status, 404, "a recovery code works only once");
  assert.equal((await call("POST", "/keys/recover", { body: { recoveryCode: "garbage" } })).status, 400);
  k.secret = r.data.keys.secret;
  k.recoveryCode = r.data.keys.recoveryCode;
});

await step("rate limiting kicks in on /join", async () => {
  const codes = [];
  for (let i = 0; i < 40; i++) {
    codes.push((await call("POST", "/join", { key: k.publicTest, body: { email: `bulk${i}@example.com` } })).status);
  }
  assert.ok(codes.includes(429), "expected at least one 429");
  assert.ok(codes.filter((c) => c === 201).length <= 30, "no more than 30 joins per minute per IP");
});

console.log(`\nAll ${passed} checks passed.`);
