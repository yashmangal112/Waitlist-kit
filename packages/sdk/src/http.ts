export const DEFAULT_BASE_URL = "https://waitlist-inline.vercel.app"; // <- change to your deployed site before publishing

export class WaitlistError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 0) {
    super(message);
    this.name = "WaitlistError";
    this.code = code;
    this.status = status;
  }
}

export type FetchLike = typeof fetch;

export interface RequestOptions {
  key?: string;
  body?: unknown;
  /** return the raw response text (used for CSV) */
  raw?: boolean;
}

export async function request<T>(
  fetchImpl: FetchLike,
  baseUrl: string,
  method: string,
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const url = `${baseUrl.replace(/\/+$/, "")}/api/v1${path}`;
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method,
      headers: {
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(opts.key ? { Authorization: `Bearer ${opts.key}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new WaitlistError("network_error", `Couldn't reach ${baseUrl}. Check your connection and the baseUrl.`);
  }

  const text = await res.text();
  if (!res.ok) {
    let err: { error?: { code?: string; message?: string } } = {};
    try {
      err = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    throw new WaitlistError(
      err.error?.code ?? `http_${res.status}`,
      err.error?.message ?? `Request failed with status ${res.status}.`,
      res.status,
    );
  }
  if (opts.raw) return text as unknown as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new WaitlistError("bad_response", "The server sent a response that isn't JSON.", res.status);
  }
}
