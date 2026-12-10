import { bearer, projectByPublicKey } from "@/lib/auth";
import { query } from "@/lib/db";
import { ApiError, clientIp, handle, json, preflight, readJson } from "@/lib/http";
import { limit } from "@/lib/ratelimit";
import { normalizeOrigin, parseEmail, parseMetadata } from "@/lib/validate";
import { parseKey } from "@/lib/keys";

export const dynamic = "force-dynamic";

export const OPTIONS = () => preflight();

/**
 * Called from the end user's browser on the developer's site, with a PUBLIC key.
 * The key decides the mode: wl_pk_test_* -> test bucket, wl_pk_live_* -> live bucket.
 */
export const POST = handle(
  async (req) => {
    const body = await readJson(req);
    const key = bearer(req) ?? (typeof body.key === "string" ? body.key : null);
    const parsed = key ? parseKey(key) : null;

    if (parsed && parsed.type !== "public") {
      throw new ApiError(403, "secret_key_in_browser", "Use your public key (wl_pk_...) here. Never ship a secret key to a browser.");
    }
    const found = key ? await projectByPublicKey(key) : null;
    if (!found) {
      await limit(`joinfail:${clientIp(req)}`, 30, 600);
      throw new ApiError(401, "invalid_key", "Unknown public key. Check you copied wl_pk_test_... or wl_pk_live_... correctly.");
    }
    const { project, mode } = found;

    await limit(`join:${project.id}:${clientIp(req)}`, 30, 60);
    await limit(`joinp:${project.id}`, 600, 60);

    const email = parseEmail(body.email);
    const metadata = parseMetadata(body.metadata);

    const origin = normalizeOrigin(req.headers.get("origin")) ?? normalizeOrigin(req.headers.get("referer"));
    if (mode === "live" && project.allowed_origins.length > 0 && origin && !project.allowed_origins.includes(origin)) {
      throw new ApiError(403, "origin_not_allowed", `${origin} is not in this project's allowed origins.`);
    }

    const ins = await query<{ id: string }>(
      `INSERT INTO signups (project_id, mode, email, origin, metadata)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (project_id, mode, email) DO NOTHING
       RETURNING id`,
      [project.id, mode, email, origin, metadata ? JSON.stringify(metadata) : null],
    );
    const alreadyJoined = ins.rowCount === 0;

    const pos = await query<{ position: number }>(
      `SELECT count(*)::int AS position FROM signups
       WHERE project_id = $1 AND mode = $2
         AND id <= (SELECT id FROM signups WHERE project_id = $1 AND mode = $2 AND email = $3)`,
      [project.id, mode, email],
    );

    return json({ ok: true, alreadyJoined, position: pos.rows[0].position, mode }, { status: alreadyJoined ? 200 : 201 });
  },
  { cors: true },
);
