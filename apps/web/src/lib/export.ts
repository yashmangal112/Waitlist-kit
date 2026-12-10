import { authOwner } from "./auth";
import { toCsv } from "./csv";
import { query } from "./db";
import { json } from "./http";
import { parseMode } from "./validate";

const MAX_EXPORT_ROWS = 100_000;

/** Shared by GET /signups.csv and GET /signups.json */
export async function exportSignups(req: Request, format: "csv" | "json") {
  const { project } = await authOwner(req, "read");
  const mode = parseMode(new URL(req.url).searchParams.get("mode"));

  const r = await query<{
    id: string;
    email: string;
    origin: string | null;
    metadata: Record<string, unknown> | null;
    created_at: Date;
  }>(
    `SELECT id, email, origin, metadata, created_at FROM signups
     WHERE project_id = $1 AND mode = $2 ORDER BY id ASC LIMIT ${MAX_EXPORT_ROWS}`,
    [project.id, mode],
  );
  const rows = r.rows.map((s) => ({
    email: s.email,
    joined_at: s.created_at.toISOString(),
    origin: s.origin ?? "",
    metadata: s.metadata ? JSON.stringify(s.metadata) : "",
  }));

  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `waitlist-${mode}-${stamp}.${format}`;
  const disposition = { "Content-Disposition": `attachment; filename="${filename}"` };

  if (format === "csv") {
    return new Response(toCsv(rows, ["email", "joined_at", "origin", "metadata"]), {
      headers: { "Content-Type": "text/csv; charset=utf-8", ...disposition },
    });
  }
  return json(
    {
      mode,
      count: rows.length,
      signups: r.rows.map((s) => ({
        email: s.email,
        joinedAt: s.created_at,
        origin: s.origin,
        metadata: s.metadata,
      })),
    },
    { headers: disposition },
  );
}
