import { authOwner } from "@/lib/auth";
import { query, tx } from "@/lib/db";
import { ApiError, handle, json, readJson } from "@/lib/http";
import { hashKey, newPublicKey, newReadKey, newSecretKey } from "@/lib/keys";

export const dynamic = "force-dynamic";

const GRACE_DAYS = 7;

/**
 * POST /api/v1/keys/rotate  { "type": "secret" | "public" | "readonly", "revoke"?: true }
 *  - secret:   issues a new secret key; the old one stops working immediately.
 *  - public:   issues new test+live public keys; the old ones keep working for 7 days.
 *  - readonly: creates (or replaces) the read-only key. With revoke:true it deletes it.
 */
export const POST = handle(async (req) => {
  const { project } = await authOwner(req, "admin");
  const body = await readJson(req);

  switch (body.type) {
    case "secret": {
      const secret = newSecretKey();
      await query(`UPDATE projects SET sk_hash = $2 WHERE id = $1`, [project.id, hashKey(secret)]);
      return json({ ok: true, secret, note: "The previous secret key no longer works. Update your .env file." });
    }
    case "public": {
      const publicTest = newPublicKey("test");
      const publicLive = newPublicKey("live");
      await tx(async (c) => {
        const expires = `now() + interval '${GRACE_DAYS} days'`;
        await c.query(
          `INSERT INTO retired_public_keys (key, project_id, mode, expires_at) VALUES ($1, $3, 'test', ${expires}), ($2, $3, 'live', ${expires})
           ON CONFLICT (key) DO NOTHING`,
          [project.pk_test, project.pk_live, project.id],
        );
        await c.query(`UPDATE projects SET pk_test = $2, pk_live = $3 WHERE id = $1`, [project.id, publicTest, publicLive]);
      });
      return json({
        ok: true,
        publicTest,
        publicLive,
        graceDays: GRACE_DAYS,
        note: `Your old public keys keep working for ${GRACE_DAYS} days so you can deploy the new ones.`,
      });
    }
    case "readonly": {
      if (body.revoke === true) {
        await query(`UPDATE projects SET rk_hash = NULL WHERE id = $1`, [project.id]);
        return json({ ok: true, revoked: true });
      }
      const readOnly = newReadKey();
      await query(`UPDATE projects SET rk_hash = $2 WHERE id = $1`, [project.id, hashKey(readOnly)]);
      return json({ ok: true, readOnly, note: "Shown once. It can view and export data but cannot change or delete anything." });
    }
    default:
      throw new ApiError(400, "invalid_type", 'type must be "secret", "public" or "readonly".');
  }
});
