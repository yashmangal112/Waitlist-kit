// Usage: DATABASE_URL=postgres://... npm run db:init
// (Optional: the server also creates the tables automatically on first request.)
import pg from "pg";
import nextEnv from "@next/env";
import { SCHEMA_SQL } from "../src/lib/schema.mjs";

nextEnv.loadEnvConfig(process.cwd());

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("SELECT pg_advisory_lock(727274)");
  await client.query(SCHEMA_SQL);
  console.log("Database schema is ready.");
} finally {
  await client.end();
}
