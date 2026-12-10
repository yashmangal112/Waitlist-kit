import { authOwner } from "@/lib/auth";
import { query } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { parseMode } from "@/lib/validate";

export const dynamic = "force-dynamic";

export const GET = handle(async (req) => {
  const { project } = await authOwner(req, "read");
  const mode = parseMode(new URL(req.url).searchParams.get("mode"));
  const args = [project.id, mode];

  const [totals, daily, origins] = await Promise.all([
    query<{ total: number; last24h: number; last7d: number }>(
      `SELECT count(*)::int AS total,
              (count(*) FILTER (WHERE created_at > now() - interval '24 hours'))::int AS last24h,
              (count(*) FILTER (WHERE created_at > now() - interval '7 days'))::int AS last7d
       FROM signups WHERE project_id = $1 AND mode = $2`,
      args,
    ),
    query<{ date: string; count: number }>(
      `SELECT to_char(d::date, 'YYYY-MM-DD') AS date, coalesce(c.n, 0)::int AS count
       FROM generate_series(current_date - 29, current_date, interval '1 day') AS d
       LEFT JOIN (
         SELECT created_at::date AS day, count(*) AS n FROM signups
         WHERE project_id = $1 AND mode = $2 AND created_at >= current_date - 29
         GROUP BY 1
       ) c ON c.day = d::date
       ORDER BY d`,
      args,
    ),
    query<{ origin: string; count: number }>(
      `SELECT coalesce(origin, '(unknown)') AS origin, count(*)::int AS count
       FROM signups WHERE project_id = $1 AND mode = $2
       GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`,
      args,
    ),
  ]);

  return json({ mode, ...totals.rows[0], daily: daily.rows, origins: origins.rows });
});
