import { query } from "./db";
import { ApiError, clientIp } from "./http";
import { hashKey, parseKey, type Mode } from "./keys";
import { limit } from "./ratelimit";

export type Project = {
  id: string;
  name: string;
  pk_test: string;
  pk_live: string;
  allowed_origins: string[];
  has_read_key: boolean;
  created_at: Date;
};

export type Role = "admin" | "read";

const PROJECT_COLS = `id, name, pk_test, pk_live, allowed_origins, (rk_hash IS NOT NULL) AS has_read_key, created_at`;

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization");
  const m = h?.match(/^Bearer\s+(\S+)$/i);
  return m ? m[1] : null;
}

/** Authenticates the owner with the secret key (admin) or the read-only key (read). */
export async function authOwner(req: Request, need: Role = "read"): Promise<{ project: Project; role: Role }> {
  const ip = clientIp(req);
  await limit(`owner:${ip}`, 600, 60);

  const key = bearer(req);
  const parsed = key ? parseKey(key) : null;
  if (!key || !parsed || parsed.type === "public") {
    await limit(`authfail:${ip}`, 20, 600);
    throw new ApiError(401, "invalid_key", "Send your secret or read-only key as: Authorization: Bearer <key>.");
  }

  const column = parsed.type === "secret" ? "sk_hash" : "rk_hash";
  const r = await query<Project>(`SELECT ${PROJECT_COLS} FROM projects WHERE ${column} = $1`, [hashKey(key)]);
  if (!r.rows[0]) {
    await limit(`authfail:${ip}`, 20, 600);
    throw new ApiError(401, "invalid_key", "That key isn't valid. It may have been rotated.");
  }
  const role: Role = parsed.type === "secret" ? "admin" : "read";
  if (need === "admin" && role !== "admin") {
    throw new ApiError(403, "forbidden", "This action needs your secret key; a read-only key can't do it.");
  }
  return { project: r.rows[0], role };
}

/** Looks up a project by a public (test or live) key, including recently rotated keys. */
export async function projectByPublicKey(key: string): Promise<{ project: Project; mode: Mode } | null> {
  const parsed = parseKey(key);
  if (!parsed || parsed.type !== "public") return null;
  const mode = parsed.mode;
  const column = mode === "test" ? "pk_test" : "pk_live";

  let r = await query<Project>(`SELECT ${PROJECT_COLS} FROM projects WHERE ${column} = $1`, [key]);
  if (!r.rows[0]) {
    r = await query<Project>(
      `SELECT ${PROJECT_COLS} FROM projects WHERE id = (
         SELECT project_id FROM retired_public_keys WHERE key = $1 AND mode = $2 AND expires_at > now()
       )`,
      [key, mode],
    );
  }
  return r.rows[0] ? { project: r.rows[0], mode } : null;
}

export function publicProject(p: Project) {
  return {
    id: p.id,
    name: p.name,
    publicKeys: { test: p.pk_test, live: p.pk_live },
    allowedOrigins: p.allowed_origins,
    hasReadKey: p.has_read_key,
    createdAt: p.created_at,
  };
}
