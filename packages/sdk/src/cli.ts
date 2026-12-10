import path from "node:path";
import { DEFAULT_BASE_URL, WaitlistError, request } from "./http";
import { ENV_NAMES, ensureGitignore, readProjectEnv, upsertEnvFile } from "./env";
import type { ListResult, Mode, ProjectInfo } from "./types";

const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const paint = (code: string) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = paint("1");
const dim = paint("2");
const green = paint("32");
const yellow = paint("33");
const red = paint("31");

type Flags = Record<string, string | true>;

function parseArgs(argv: string[]): { positional: string[]; flags: Flags } {
  const positional: string[] = [];
  const flags: Flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq > -1) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else if (argv[i + 1] && !argv[i + 1].startsWith("--")) flags[a.slice(2)] = argv[++i];
      else flags[a.slice(2)] = true;
    } else positional.push(a);
  }
  return { positional, flags };
}

const HELP = `
${bold("waitlist-kit")}: a waitlist for any website, in three lines.

${bold("Commands")}
  init                      Create a project, save your keys to .env.local
  keys                      Show your public test/live keys (and where the secret lives)
  list [--test|--live]      Print signups   [--limit 50] [--json] [--csv]
  stats [--test|--live]     Totals and top sites
  dashboard [--test]        Print your dashboard link
  rotate secret|public|readonly
                            Replace a key (secret: old one stops at once; public: 7-day grace)
  recover <recovery-code>   Lost your secret key? Get a new one with your recovery code
  help

${bold("Options")}
  --base-url <url>   Server to use (default ${DEFAULT_BASE_URL}, or WAITLIST_BASE_URL)
  --key <wl_sk_...>  Secret key (default: WAITLIST_SECRET_KEY from env, .env.local or .env)
  --env-file <path>  File to save keys to (default .env.local)
`;

function fail(message: string, hint?: string): never {
  console.error(`${red("Error:")} ${message}`);
  if (hint) console.error(dim(hint));
  process.exit(1);
}

interface Ctx {
  cwd: string;
  baseUrl: string;
  envFile: string;
  flags: Flags;
  env: Record<string, string>;
}

const str = (v: string | true | undefined) => (typeof v === "string" ? v : undefined);

function secretKey(ctx: Ctx): string {
  const k = str(ctx.flags.key) ?? process.env[ENV_NAMES.secret] ?? ctx.env[ENV_NAMES.secret];
  if (!k) {
    fail(
      "No secret key found.",
      `Run "npx waitlist-kit init", set ${ENV_NAMES.secret}, or pass --key. Lost it? Use "npx waitlist-kit recover <recovery-code>".`,
    );
  }
  return k;
}

const mode = (flags: Flags): Mode => (flags.test ? "test" : "live");
const api = <T>(ctx: Ctx, method: string, p: string, body?: unknown, key?: string) =>
  request<T>(fetch, ctx.baseUrl, method, p, { key, body });

function dashboardUrl(ctx: Ctx, secret: string, m: Mode = "live") {
  return `${ctx.baseUrl.replace(/\/+$/, "")}/dashboard/${m}#${secret}`;
}

function saveKeys(ctx: Ctx, keys: { secret?: string; publicTest?: string; publicLive?: string }) {
  const entries: Record<string, string> = {};
  if (keys.secret) entries[ENV_NAMES.secret] = keys.secret;
  if (keys.publicTest) entries[ENV_NAMES.publicTest] = keys.publicTest;
  if (keys.publicLive) entries[ENV_NAMES.publicLive] = keys.publicLive;
  if (ctx.baseUrl !== DEFAULT_BASE_URL) entries[ENV_NAMES.baseUrl] = ctx.baseUrl;
  upsertEnvFile(ctx.envFile, entries);
  const ignored = ensureGitignore(ctx.cwd);
  console.log(green("✔") + ` Saved to ${path.relative(ctx.cwd, ctx.envFile) || ctx.envFile}` + (ignored ? " (added to .gitignore)" : ""));
}

function printRecovery(code: string) {
  console.log("");
  console.log(bold(yellow("Recovery code: save it in a password manager now. It is shown only once.")));
  console.log(`  ${code}`);
  console.log(dim("  If you lose your secret key: npx waitlist-kit recover <this code>"));
}

async function cmdInit(ctx: Ctx) {
  if (ctx.env[ENV_NAMES.secret] && !ctx.flags.force) {
    fail(
      `This folder already has a waitlist project (${ENV_NAMES.secret} is set).`,
      "Use --force to create a second, separate project anyway.",
    );
  }
  const origins = str(ctx.flags.origins)?.split(",").map((s) => s.trim()).filter(Boolean);
  const res = await api<{
    project: { id: string; name: string };
    keys: { publicTest: string; publicLive: string; secret: string; recoveryCode: string };
  }>(ctx, "POST", "/projects", { name: str(ctx.flags.name), allowedOrigins: origins });

  console.log(green("✔") + ` Created ${bold(res.project.name)} ${dim(`(${res.project.id})`)}\n`);
  console.log(bold("Public keys") + dim(" (safe to put in your website code)"));
  console.log(`  test  ${res.keys.publicTest}`);
  console.log(`  live  ${res.keys.publicLive}\n`);
  console.log(bold("Secret key") + dim(" (server only, never commit it)"));
  console.log(`  ${res.keys.secret}\n`);
  if (!ctx.flags["no-env"]) saveKeys(ctx, res.keys);
  printRecovery(res.keys.recoveryCode);
  console.log("\n" + bold("Your dashboard"));
  console.log(`  ${dashboardUrl(ctx, res.keys.secret)}`);
  console.log("\n" + bold("Add it to your site"));
  console.log(dim("  import { Waitlist } from \"waitlist-kit\";"));
  console.log(dim(`  const waitlist = new Waitlist({ key: "${res.keys.publicTest}" }); // swap for the live key when you launch`));
  console.log(dim("  await waitlist.join(\"user@example.com\");"));
}

async function cmdKeys(ctx: Ctx) {
  const secret = secretKey(ctx);
  const me = await api<ProjectInfo>(ctx, "GET", "/projects/me", undefined, secret);
  console.log(bold(me.project.name) + dim(` (${me.project.id})`) + `  role: ${me.role}`);
  console.log(`  test  ${me.project.publicKeys.test}`);
  console.log(`  live  ${me.project.publicKeys.live}`);
  console.log(dim(`  secret  ${secret.slice(0, 10)}… (from ${ctx.flags.key ? "--key" : "your environment"})`));
  console.log(dim(`  allowed origins: ${me.project.allowedOrigins.join(", ") || "(any)"}`));
}

async function cmdList(ctx: Ctx) {
  const secret = secretKey(ctx);
  const m = mode(ctx.flags);
  const want = Math.max(1, Number(str(ctx.flags.limit) ?? 50) || 50);

  if (ctx.flags.csv) {
    process.stdout.write(await request<string>(fetch, ctx.baseUrl, "GET", `/signups.csv?mode=${m}`, { key: secret, raw: true }));
    return;
  }
  const rows: ListResult["signups"] = [];
  let cursor: string | null = null;
  do {
    const qs: string = `mode=${m}&limit=${Math.min(200, want - rows.length)}${cursor ? `&cursor=${cursor}` : ""}`;
    const page: ListResult = await api<ListResult>(ctx, "GET", `/signups?${qs}`, undefined, secret);
    rows.push(...page.signups);
    cursor = page.nextCursor;
  } while (cursor && rows.length < want);

  if (ctx.flags.json) return void console.log(JSON.stringify(rows, null, 2));
  if (rows.length === 0) {
    console.log(`No ${m} signups yet.`);
    return;
  }
  const w = Math.max(5, ...rows.map((r) => r.email.length));
  console.log(bold("EMAIL".padEnd(w)) + "  " + bold("JOINED".padEnd(16)) + "  " + bold("FROM"));
  for (const r of rows) {
    const when = new Date(r.createdAt).toISOString().slice(0, 16).replace("T", " ");
    console.log(r.email.padEnd(w) + "  " + when.padEnd(16) + "  " + (r.origin ?? dim("-")));
  }
  console.log(dim(`\n${rows.length} ${m} signup${rows.length === 1 ? "" : "s"} shown`));
}

async function cmdStats(ctx: Ctx) {
  const secret = secretKey(ctx);
  const m = mode(ctx.flags);
  const s = await api<{ total: number; last24h: number; last7d: number; origins: { origin: string; count: number }[] }>(
    ctx, "GET", `/stats?mode=${m}`, undefined, secret,
  );
  console.log(`${bold(String(s.total))} ${m} signups  ${dim(`(${s.last24h} in the last 24h, ${s.last7d} in the last 7 days)`)}`);
  for (const o of s.origins) console.log(`  ${String(o.count).padStart(5)}  ${o.origin}`);
}

async function cmdRotate(ctx: Ctx, what: string | undefined) {
  const secret = secretKey(ctx);
  if (what === "secret") {
    const r = await api<{ secret: string }>(ctx, "POST", "/keys/rotate", { type: "secret" }, secret);
    console.log(green("✔") + " New secret key issued. The old one no longer works.");
    console.log(`  ${r.secret}`);
    saveKeys(ctx, { secret: r.secret });
  } else if (what === "public") {
    const r = await api<{ publicTest: string; publicLive: string; graceDays: number }>(ctx, "POST", "/keys/rotate", { type: "public" }, secret);
    console.log(green("✔") + ` New public keys issued. The old ones keep working for ${r.graceDays} days, so deploy the new ones in that window.`);
    console.log(`  test  ${r.publicTest}\n  live  ${r.publicLive}`);
    saveKeys(ctx, r);
  } else if (what === "readonly") {
    const r = await api<{ readOnly: string }>(ctx, "POST", "/keys/rotate", { type: "readonly" }, secret);
    console.log(green("✔") + " Read-only key created. It can view and export but not change anything. Shown once:");
    console.log(`  ${r.readOnly}`);
    console.log(dim(`  Share link: ${dashboardUrl(ctx, r.readOnly)}`));
  } else {
    fail("Say what to rotate: secret, public or readonly.", "Example: npx waitlist-kit rotate secret");
  }
}

async function cmdRecover(ctx: Ctx, code: string | undefined) {
  if (!code) fail("Pass your recovery code.", "Example: npx waitlist-kit recover wl_rc_xxxx-xxxx-xxxx-xxxx-xxxx-xxxx");
  const r = await api<{
    project: { name: string };
    keys: { secret: string; recoveryCode: string; publicTest: string; publicLive: string };
  }>(ctx, "POST", "/keys/recover", { recoveryCode: code });
  console.log(green("✔") + ` Recovered ${bold(r.project.name)}. New secret key:`);
  console.log(`  ${r.keys.secret}`);
  saveKeys(ctx, r.keys);
  printRecovery(r.keys.recoveryCode);
  console.log(dim("\nYour old recovery code and old secret key no longer work."));
  console.log(`Dashboard: ${dashboardUrl(ctx, r.keys.secret)}`);
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [command, arg] = positional;
  if (!command || command === "help" || flags.help || flags.h) return void console.log(HELP);
  if (typeof fetch !== "function") fail("This CLI needs Node 18 or newer.");

  const cwd = process.cwd();
  const env = readProjectEnv(cwd);
  const baseUrl = (str(flags["base-url"]) ?? process.env[ENV_NAMES.baseUrl] ?? env[ENV_NAMES.baseUrl] ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  const envFile = path.resolve(cwd, str(flags["env-file"]) ?? ".env.local");
  const ctx: Ctx = { cwd, baseUrl, envFile, flags, env };

  switch (command) {
    case "init": return cmdInit(ctx);
    case "keys": return cmdKeys(ctx);
    case "list": return cmdList(ctx);
    case "stats": return cmdStats(ctx);
    case "dashboard": return void console.log(dashboardUrl(ctx, secretKey(ctx), mode(flags)));
    case "rotate": return cmdRotate(ctx, arg);
    case "recover": return cmdRecover(ctx, arg);
    default:
      fail(`Unknown command "${command}".`, 'Run "npx waitlist-kit help" to see what is available.');
  }
}

main().catch((err) => {
  if (err instanceof WaitlistError) fail(err.message, `(${err.code})`);
  fail(err instanceof Error ? err.message : String(err));
});
