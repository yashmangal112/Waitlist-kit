import { query } from "./db";
import { ApiError } from "./http";

/**
 * Fixed-window rate limiter stored in Postgres, so it works across serverless instances.
 * Throws a 429 once `max` hits have been counted in the current window.
 */
export async function limit(bucket: string, max: number, windowSec: number) {
  const now = Math.floor(Date.now() / 1000);
  const win = Math.floor(now / windowSec) * windowSec;
  const r = await query<{ count: number }>(
    `INSERT INTO rate_limits (bucket, window_start, count) VALUES ($1, $2, 1)
     ON CONFLICT (bucket, window_start) DO UPDATE SET count = rate_limits.count + 1
     RETURNING count`,
    [bucket, win],
  );
  if (Math.random() < 0.01) {
    query(`DELETE FROM rate_limits WHERE window_start < $1`, [now - 86400]).catch(() => {});
  }
  if (r.rows[0].count > max) {
    const retryAfter = Math.max(1, win + windowSec - now);
    throw new ApiError(429, "rate_limited", `Too many requests. Try again in ${retryAfter}s.`, {
      "Retry-After": String(retryAfter),
    });
  }
}
