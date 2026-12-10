import { authOwner } from "@/lib/auth";
import { query } from "@/lib/db";
import { ApiError, handle, json } from "@/lib/http";
import { parseMode } from "@/lib/validate";

export const dynamic = "force-dynamic";

export const GET = handle(async (req) => {
  const { project } = await authOwner(req, "read");
  const sp = new URL(req.url).searchParams;
  const mode = parseMode(sp.get("mode"));
  const limitN = Math.min(200, Math.max(1, Number(sp.get("limit") ?? 50) || 50));
  const cursor = sp.get("cursor");
  const q = (sp.get("q") ?? "").trim().slice(0, 100);

  if (cursor && !/^\d{1,18}$/.test(cursor)) throw new ApiError(400, "invalid_cursor", "cursor must be a signup id.");

  const params: unknown[] = [project.id, mode];
  let where = `project_id = $1 AND mode = $2`;
  if (cursor) {
    params.push(cursor);
    where += ` AND id < $${params.length}`;
  }
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
    where += ` AND (email ILIKE $${params.length} OR origin ILIKE $${params.length})`;
  }
  params.push(limitN + 1);

  const r = await query<{
    id: string;
    email: string;
    origin: string | null;
    metadata: Record<string, unknown> | null;
    created_at: Date;
  }>(
    `SELECT id, email, origin, metadata, created_at FROM signups
     WHERE ${where} ORDER BY id DESC LIMIT $${params.length}`,
    params,
  );

  const hasMore = r.rows.length > limitN;
  const rows = hasMore ? r.rows.slice(0, limitN) : r.rows;
  return json({
    mode,
    signups: rows.map((s) => ({
      id: s.id,
      email: s.email,
      origin: s.origin,
      metadata: s.metadata,
      createdAt: s.created_at,
    })),
    nextCursor: hasMore ? rows[rows.length - 1].id : null,
  });
});

/** DELETE /api/v1/signups?mode=test  — wipes test data only. Live data is never bulk-deleted. */
export const DELETE = handle(async (req) => {
  const { project } = await authOwner(req, "admin");
  const mode = parseMode(new URL(req.url).searchParams.get("mode"), "test");
  if (mode !== "test") {
    throw new ApiError(400, "live_wipe_blocked", "Bulk delete is only available for test data. Delete live signups one by one.");
  }
  const r = await query(`DELETE FROM signups WHERE project_id = $1 AND mode = 'test'`, [project.id]);
  return json({ ok: true, deleted: r.rowCount ?? 0 });
});
