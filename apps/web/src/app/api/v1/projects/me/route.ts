import { authOwner, publicProject } from "@/lib/auth";
import { query } from "@/lib/db";
import { handle, json, readJson } from "@/lib/http";
import { parseName, parseOrigins } from "@/lib/validate";

export const dynamic = "force-dynamic";

export const GET = handle(async (req) => {
  const { project, role } = await authOwner(req, "read");
  const counts = await query<{ mode: string; n: number }>(
    `SELECT mode, count(*)::int AS n FROM signups WHERE project_id = $1 GROUP BY mode`,
    [project.id],
  );
  const totals = { test: 0, live: 0 };
  for (const row of counts.rows) totals[row.mode as "test" | "live"] = row.n;
  return json({ role, project: publicProject(project), totals });
});

export const PATCH = handle(async (req) => {
  const { project } = await authOwner(req, "admin");
  const body = await readJson(req);
  const name = "name" in body ? parseName(body.name, project.name) : project.name;
  const origins = "allowedOrigins" in body ? parseOrigins(body.allowedOrigins) : project.allowed_origins;
  await query(`UPDATE projects SET name = $2, allowed_origins = $3 WHERE id = $1`, [project.id, name, origins]);
  return json({ ok: true, name, allowedOrigins: origins });
});
