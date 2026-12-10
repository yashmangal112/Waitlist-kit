import { authOwner } from "@/lib/auth";
import { query } from "@/lib/db";
import { ApiError, handle, json } from "@/lib/http";

export const dynamic = "force-dynamic";

export const DELETE = handle<{ id: string }>(async (req, { id }) => {
  const { project } = await authOwner(req, "admin");
  if (!/^\d{1,18}$/.test(id)) throw new ApiError(400, "invalid_id", "Signup id must be a number.");
  const r = await query(`DELETE FROM signups WHERE id = $1 AND project_id = $2`, [id, project.id]);
  if (!r.rowCount) throw new ApiError(404, "not_found", "No signup with that id in this project.");
  return json({ ok: true });
});
