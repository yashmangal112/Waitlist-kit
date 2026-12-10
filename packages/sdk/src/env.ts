import fs from "node:fs";
import path from "node:path";

export const ENV_NAMES = {
  secret: "WAITLIST_SECRET_KEY",
  publicTest: "WAITLIST_PUBLIC_KEY_TEST",
  publicLive: "WAITLIST_PUBLIC_KEY_LIVE",
  baseUrl: "WAITLIST_BASE_URL",
} as const;

export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

/** Reads .env.local then .env from `dir` (first file wins per variable). */
export function readProjectEnv(dir: string): Record<string, string> {
  const merged: Record<string, string> = {};
  for (const name of [".env", ".env.local"]) {
    const file = path.join(dir, name);
    if (fs.existsSync(file)) Object.assign(merged, parseEnv(fs.readFileSync(file, "utf8")));
  }
  return merged;
}

/** Updates existing KEY=value lines in place and appends the missing ones. Other lines are untouched. */
export function upsertEnvFile(file: string, entries: Record<string, string>): void {
  const existing = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const lines = existing === "" ? [] : existing.replace(/\n$/, "").split(/\r?\n/);
  const remaining = { ...entries };
  const next = lines.map((line) => {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (m && m[1] in remaining) {
      const v = remaining[m[1]];
      delete remaining[m[1]];
      return `${m[1]}=${v}`;
    }
    return line;
  });
  for (const [k, v] of Object.entries(remaining)) next.push(`${k}=${v}`);
  fs.writeFileSync(file, next.join("\n") + "\n", { mode: 0o600 });
}

/** Makes sure .env.local (and .env) are git-ignored so the secret key is never committed. */
export function ensureGitignore(dir: string): boolean {
  const file = path.join(dir, ".gitignore");
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const patterns = text.split(/\r?\n/).map((l) => l.trim());
  const covered = patterns.some((p) => [".env.local", ".env*", ".env.*", "*.local", ".env"].includes(p));
  if (covered) return false;
  const prefix = text === "" || text.endsWith("\n") ? "" : "\n";
  fs.writeFileSync(file, `${text}${prefix}\n# waitlist-kit secrets\n.env.local\n`);
  return true;
}
