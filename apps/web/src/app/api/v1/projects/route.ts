import { siteOrigin } from "@/lib/config";
import { query } from "@/lib/db";
import { clientIp, handle, json, readJson } from "@/lib/http";
import {
  hashKey,
  newProjectId,
  newPublicKey,
  newRecoveryCode,
  newSecretKey,
} from "@/lib/keys";
import { limit } from "@/lib/ratelimit";
import { parseName, parseOrigins } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** Creates a project and returns every key once. Called by `npx waitlist-kit init`. */
export const POST = handle(async (req) => {
  await limit(`create:${clientIp(req)}`, 5, 3600);
  const body = await readJson(req);
  const name = parseName(body.name);
  const allowedOrigins = parseOrigins(body.allowedOrigins);

  const id = newProjectId();
  const publicTest = newPublicKey("test");
  const publicLive = newPublicKey("live");
  const secret = newSecretKey();
  const recoveryCode = newRecoveryCode();

  await query(
    `INSERT INTO projects (id, name, pk_test, pk_live, sk_hash, rc_hash, allowed_origins)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, name, publicTest, publicLive, hashKey(secret), hashKey(recoveryCode), allowedOrigins],
  );

  return json(
    {
      project: { id, name, allowedOrigins },
      keys: { publicTest, publicLive, secret, recoveryCode },
      dashboardUrl: `${siteOrigin(req)}/dashboard/live#${secret}`,
      note: "Store the secret key and recovery code now. Only their hashes are kept, so they cannot be shown again.",
    },
    { status: 201 },
  );
});
