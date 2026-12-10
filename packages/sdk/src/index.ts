import { DEFAULT_BASE_URL, WaitlistError, request, type FetchLike } from "./http";
import type { JoinResult, Metadata, Mode } from "./types";

export { DEFAULT_BASE_URL, WaitlistError };
export type { JoinResult, Metadata, Mode };

export interface WaitlistOptions {
  /** Your PUBLIC key: wl_pk_test_... while testing, wl_pk_live_... in production. */
  key: string;
  /** Override only if you self-host the server. */
  baseUrl?: string;
  /** Custom fetch (tests, older runtimes). Defaults to the global fetch. */
  fetch?: FetchLike;
}

export class Waitlist {
  /** "test" or "live", read from the key prefix */
  readonly mode: Mode;
  private readonly key: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: WaitlistOptions) {
    const key = options?.key ?? "";
    if (/^wl_(sk|rk)_/.test(key)) {
      throw new WaitlistError(
        "secret_key_in_browser",
        "That's a secret or read-only key. Use your public key (wl_pk_...) with Waitlist; keep secret keys on the server.",
      );
    }
    const m = key.match(/^wl_pk_(test|live)_[a-f0-9]{32}$/);
    if (!m) {
      throw new WaitlistError("invalid_key", "Expected a public key like wl_pk_test_... or wl_pk_live_....");
    }
    const fetchImpl = options.fetch ?? (typeof fetch === "function" ? fetch.bind(globalThis) : undefined);
    if (!fetchImpl) {
      throw new WaitlistError("no_fetch", "No fetch available. Pass one in: new Waitlist({ key, fetch }).");
    }
    this.key = key;
    this.mode = m[1] as Mode;
    this.baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
    this.fetchImpl = fetchImpl;
  }

  /**
   * Adds an email to the waitlist. Safe to call twice with the same email.
   * Throws WaitlistError (check `.code`) on invalid emails, bad keys, blocked origins or rate limits.
   */
  async join(email: string, metadata?: Metadata): Promise<JoinResult> {
    const value = typeof email === "string" ? email.trim() : "";
    if (!value.includes("@")) throw new WaitlistError("invalid_email", "Enter a valid email address.");
    return request<JoinResult>(this.fetchImpl, this.baseUrl, "POST", "/join", {
      key: this.key,
      body: { email: value, ...(metadata ? { metadata } : {}) },
    });
  }
}

export default Waitlist;
