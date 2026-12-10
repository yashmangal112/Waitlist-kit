import { DEFAULT_BASE_URL, WaitlistError, request, type FetchLike } from "./http";
import type { ListResult, Mode, ProjectInfo, Signup, Stats } from "./types";

export { WaitlistError };
export type { ListResult, Mode, ProjectInfo, Signup, Stats };

export interface WaitlistAdminOptions {
  /** Secret key (wl_sk_...) for full access, or read-only key (wl_rk_...). SERVER-SIDE ONLY. */
  key: string;
  baseUrl?: string;
  fetch?: FetchLike;
}

/** Server-side client for reading your signups. Never use this in browser code. */
export class WaitlistAdmin {
  private readonly key: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: WaitlistAdminOptions) {
    if (!/^wl_(sk|rk)_[a-f0-9]{48}$/.test(options?.key ?? "")) {
      throw new WaitlistError("invalid_key", "Expected a secret key (wl_sk_...) or read-only key (wl_rk_...).");
    }
    const fetchImpl = options.fetch ?? (typeof fetch === "function" ? fetch.bind(globalThis) : undefined);
    if (!fetchImpl) throw new WaitlistError("no_fetch", "No fetch available. Pass one in.");
    this.key = options.key;
    this.baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
    this.fetchImpl = fetchImpl;
  }

  private call<T>(method: string, path: string, body?: unknown, raw = false) {
    return request<T>(this.fetchImpl, this.baseUrl, method, path, { key: this.key, body, raw });
  }

  project() {
    return this.call<ProjectInfo>("GET", "/projects/me");
  }

  stats(mode: Mode = "live") {
    return this.call<Stats>("GET", `/stats?mode=${mode}`);
  }

  list(opts: { mode?: Mode; limit?: number; cursor?: string; q?: string } = {}) {
    const p = new URLSearchParams({ mode: opts.mode ?? "live" });
    if (opts.limit) p.set("limit", String(opts.limit));
    if (opts.cursor) p.set("cursor", opts.cursor);
    if (opts.q) p.set("q", opts.q);
    return this.call<ListResult>("GET", `/signups?${p}`);
  }

  /** Walks every page, newest first. */
  async *all(mode: Mode = "live", pageSize = 200): AsyncGenerator<Signup> {
    let cursor: string | undefined;
    do {
      const page = await this.list({ mode, limit: pageSize, cursor });
      for (const s of page.signups) yield s;
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
  }

  /** CSV text: email, joined_at, origin, metadata */
  csv(mode: Mode = "live") {
    return this.call<string>("GET", `/signups.csv?mode=${mode}`, undefined, true);
  }

  remove(id: string) {
    return this.call<{ ok: true }>("DELETE", `/signups/${encodeURIComponent(id)}`);
  }

  clearTestData() {
    return this.call<{ ok: true; deleted: number }>("DELETE", "/signups?mode=test");
  }

  rotateSecretKey() {
    return this.call<{ ok: true; secret: string }>("POST", "/keys/rotate", { type: "secret" });
  }

  rotatePublicKeys() {
    return this.call<{ ok: true; publicTest: string; publicLive: string; graceDays: number }>("POST", "/keys/rotate", {
      type: "public",
    });
  }

  createReadOnlyKey() {
    return this.call<{ ok: true; readOnly: string }>("POST", "/keys/rotate", { type: "readonly" });
  }

  setAllowedOrigins(allowedOrigins: string[]) {
    return this.call<{ ok: true; allowedOrigins: string[] }>("PATCH", "/projects/me", { allowedOrigins });
  }
}

export default WaitlistAdmin;
