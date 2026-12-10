import { ApiError } from "./http";
import type { Mode } from "./keys";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function parseEmail(v: unknown): string {
  const email = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    throw new ApiError(400, "invalid_email", "Enter a valid email address.");
  }
  return email;
}

export function parseMode(v: string | null, fallback: Mode = "live"): Mode {
  if (v === null || v === "") return fallback;
  if (v === "test" || v === "live") return v;
  throw new ApiError(400, "invalid_mode", 'mode must be "test" or "live".');
}

/** Flat object, at most 10 keys, short string/number/boolean values. Anything else is rejected. */
export function parseMetadata(v: unknown): Record<string, string | number | boolean> | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "object" || Array.isArray(v)) {
    throw new ApiError(400, "invalid_metadata", "metadata must be an object.");
  }
  const entries = Object.entries(v as Record<string, unknown>);
  if (entries.length > 10) throw new ApiError(400, "invalid_metadata", "metadata can have at most 10 keys.");
  const out: Record<string, string | number | boolean> = {};
  for (const [k, val] of entries) {
    if (k.length > 40) throw new ApiError(400, "invalid_metadata", "metadata keys must be 40 characters or fewer.");
    if (typeof val === "string") {
      if (val.length > 200) throw new ApiError(400, "invalid_metadata", "metadata values must be 200 characters or fewer.");
      out[k] = val;
    } else if (typeof val === "number" || typeof val === "boolean") {
      out[k] = val;
    } else {
      throw new ApiError(400, "invalid_metadata", "metadata values must be strings, numbers or booleans.");
    }
  }
  return Object.keys(out).length ? out : null;
}

export function normalizeOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.origin;
  } catch {
    return null;
  }
}

export function parseOrigins(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 20) {
    throw new ApiError(400, "invalid_origins", "allowedOrigins must be a list of at most 20 URLs.");
  }
  const out = new Set<string>();
  for (const item of v) {
    const origin = typeof item === "string" ? normalizeOrigin(item.trim()) : null;
    if (!origin) {
      throw new ApiError(400, "invalid_origins", `"${String(item)}" is not a valid origin like https://example.com.`);
    }
    out.add(origin);
  }
  return [...out];
}

export function parseName(v: unknown, fallback = "My waitlist"): string {
  if (typeof v !== "string") return fallback;
  const name = v.trim().slice(0, 80);
  return name || fallback;
}
