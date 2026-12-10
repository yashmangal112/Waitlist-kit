import { query } from "@/lib/db";
import { ApiError, clientIp, handle, json, readJson } from "@/lib/http";
import { hashKey, newRecoveryCode, newSecretKey, normalizeRecoveryCode } from "@/lib/keys";
import { limit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/keys/recover  { "recoveryCode": "wl_rc_..." }
 * Use when the secret key is lost. Issues a NEW secret key and a NEW recovery code;
 * the old secret key and the used recovery code stop working.
 */
export const POST = handle(async (req) => {
  const ip = clientIp(req);
  await limit(`recover:${ip}`, 10, 3600);
  const body = await readJson(req);
  const code = typeof body.recoveryCode === "string" ? normalizeRecoveryCode(body.recoveryCode) : "";
  if (!/^wl_rc_[a-f0-9]{4}(-[a-f0-9]{4}){5}$/.test(code)) {
    throw new ApiError(400, "invalid_recovery_code", "Recovery codes look like wl_rc_xxxx-xxxx-xxxx-xxxx-xxxx-xxxx.");
  }

  const secret = newSecretKey();
  const recoveryCode = newRecoveryCode();
  // Single atomic statement so a code can only ever be used once, even under races.
  const r = await query<{ id: string; name: string; pk_test: string; pk_live: string }>(
    `UPDATE projects SET sk_hash = $2, rc_hash = $3 WHERE rc_hash = $1
     RETURNING id, name, pk_test, pk_live`,
    [hashKey(code), hashKey(secret), hashKey(recoveryCode)],
  );
  if (!r.rows[0]) {
    throw new ApiError(404, "recovery_failed", "That recovery code didn't match any project. It may already have been used.");
  }
  const p = r.rows[0];
  return json({
    ok: true,
    project: { id: p.id, name: p.name },
    keys: { secret, recoveryCode, publicTest: p.pk_test, publicLive: p.pk_live },
    note: "Save the new secret key and the new recovery code. The old ones no longer work.",
  });
});
