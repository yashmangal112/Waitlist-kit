import assert from "node:assert/strict";
import test from "node:test";
import { Waitlist, WaitlistError } from "../dist/index.js";
import { WaitlistAdmin } from "../dist/admin.js";

const PK_TEST = "wl_pk_test_" + "a".repeat(32);
const PK_LIVE = "wl_pk_live_" + "b".repeat(32);
const SK = "wl_sk_" + "c".repeat(48);

function mockFetch(handler) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const { status = 200, body = {} } = handler(url, init, calls.length) ?? {};
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
  fn.calls = calls;
  return fn;
}

test("join posts the email with the public key and returns the result", async () => {
  const f = mockFetch(() => ({ status: 201, body: { ok: true, alreadyJoined: false, position: 7, mode: "test" } }));
  const wl = new Waitlist({ key: PK_TEST, baseUrl: "https://example.test/", fetch: f });
  assert.equal(wl.mode, "test");
  const r = await wl.join("  Me@Example.com ", { source: "hero" });
  assert.equal(r.position, 7);
  const { url, init } = f.calls[0];
  assert.equal(url, "https://example.test/api/v1/join");
  assert.equal(init.method, "POST");
  assert.equal(init.headers.Authorization, `Bearer ${PK_TEST}`);
  assert.deepEqual(JSON.parse(init.body), { email: "Me@Example.com", metadata: { source: "hero" } });
});

test("live key is detected from the prefix", () => {
  assert.equal(new Waitlist({ key: PK_LIVE, fetch: mockFetch(() => ({})) }).mode, "live");
});

test("secret and read-only keys are refused in the browser client", () => {
  for (const key of [SK, "wl_rk_" + "d".repeat(48)]) {
    assert.throws(() => new Waitlist({ key, fetch: mockFetch(() => ({})) }), (e) => e instanceof WaitlistError && e.code === "secret_key_in_browser");
  }
  assert.throws(() => new Waitlist({ key: "nope", fetch: mockFetch(() => ({})) }), (e) => e.code === "invalid_key");
});

test("obviously bad emails fail before any request is made", async () => {
  const f = mockFetch(() => ({}));
  const wl = new Waitlist({ key: PK_TEST, fetch: f });
  await assert.rejects(wl.join("not-an-email"), (e) => e.code === "invalid_email");
  assert.equal(f.calls.length, 0);
});

test("server errors surface as WaitlistError with code and status", async () => {
  const f = mockFetch(() => ({ status: 403, body: { error: { code: "origin_not_allowed", message: "nope" } } }));
  const wl = new Waitlist({ key: PK_LIVE, fetch: f });
  await assert.rejects(wl.join("a@b.co"), (e) => e instanceof WaitlistError && e.code === "origin_not_allowed" && e.status === 403 && e.message === "nope");
});

test("network failures become network_error", async () => {
  const wl = new Waitlist({ key: PK_TEST, fetch: async () => { throw new TypeError("fetch failed"); } });
  await assert.rejects(wl.join("a@b.co"), (e) => e.code === "network_error");
});

test("admin client builds the right requests and pages through results", async () => {
  const f = mockFetch((url) => {
    if (url.includes("cursor=2")) return { body: { mode: "live", signups: [{ id: "1", email: "b@b.co" }], nextCursor: null } };
    if (url.includes("/signups?")) return { body: { mode: "live", signups: [{ id: "3", email: "a@a.co" }, { id: "2", email: "c@c.co" }], nextCursor: "2" } };
    if (url.includes(".csv")) return { body: "email,joined_at\n" };
    return { body: { ok: true } };
  });
  const admin = new WaitlistAdmin({ key: SK, baseUrl: "https://example.test", fetch: f });
  const emails = [];
  for await (const s of admin.all("live", 2)) emails.push(s.email);
  assert.deepEqual(emails, ["a@a.co", "c@c.co", "b@b.co"]);
  assert.equal(await admin.csv("test"), "email,joined_at\n");
  await admin.clearTestData();
  const last = f.calls.at(-1);
  assert.equal(last.init.method, "DELETE");
  assert.equal(last.init.headers.Authorization, `Bearer ${SK}`);
  assert.throws(() => new WaitlistAdmin({ key: PK_TEST }), (e) => e.code === "invalid_key");
});
