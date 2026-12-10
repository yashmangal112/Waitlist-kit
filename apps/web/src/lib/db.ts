import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { SCHEMA_SQL } from "./schema.mjs";

const g = globalThis as unknown as { __wlPool?: Pool; __wlReady?: Promise<void> };

function pool(): Pool {
  if (!g.__wlPool) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
    g.__wlPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    });
  }
  return g.__wlPool;
}

/** Creates the tables on first use. Safe to run from many instances at once (advisory lock). */
function ready(): Promise<void> {
  if (!g.__wlReady) {
    g.__wlReady = (async () => {
      const client = await pool().connect();
      try {
        await client.query("SELECT pg_advisory_lock(727274)");
        await client.query(SCHEMA_SQL);
      } finally {
        await client.query("SELECT pg_advisory_unlock(727274)").catch(() => {});
        client.release();
      }
    })().catch((err) => {
      g.__wlReady = undefined; // retry on the next request
      throw err;
    });
  }
  return g.__wlReady;
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
  await ready();
  return pool().query<T>(text, params);
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
