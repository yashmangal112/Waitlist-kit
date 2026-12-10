import { SITE_NAME } from "./config";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

const BASE_HEADERS = { "Cache-Control": "no-store" };

/** Only /join is callable from other websites. Every other endpoint is same-origin only. */
export const CORS_PUBLIC: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

export function json(data: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
  return new Response(JSON.stringify(data), {
    status: init.status ?? 200,
    headers: { "Content-Type": "application/json; charset=utf-8", ...BASE_HEADERS, ...init.headers },
  });
}

export function preflight() {
  return new Response(null, { status: 204, headers: { ...CORS_PUBLIC, ...BASE_HEADERS } });
}

type Ctx<P> = { params: Promise<P> };

/** Wraps a route handler: consistent JSON errors, optional CORS, no stack traces leaked. */
export function handle<P = Record<string, never>>(
  fn: (req: Request, params: P) => Promise<Response>,
  opts: { cors?: boolean } = {},
) {
  return async (req: Request, ctx: Ctx<P>): Promise<Response> => {
    const extra = opts.cors ? CORS_PUBLIC : {};
    try {
      const params = (ctx?.params ? await ctx.params : {}) as P;
      const res = await fn(req, params);
      for (const [k, v] of Object.entries({ ...extra, ...BASE_HEADERS })) {
        if (!res.headers.has(k)) res.headers.set(k, v);
      }
      return res;
    } catch (err) {
      if (err instanceof ApiError) {
        return json(
          { error: { code: err.code, message: err.message } },
          { status: err.status, headers: { ...extra, ...err.headers } },
        );
      }
      console.error(`[${SITE_NAME}] unhandled error`, err);
      return json(
        { error: { code: "internal_error", message: "Something went wrong on our side." } },
        { status: 500, headers: extra },
      );
    }
  };
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > 10_000) throw new ApiError(413, "payload_too_large", "Request body is too large.");
  if (!text.trim()) return {};
  try {
    const v = JSON.parse(text);
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    /* fall through */
  }
  throw new ApiError(400, "invalid_json", "Request body must be a JSON object.");
}

export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}
