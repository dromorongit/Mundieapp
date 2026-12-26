import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import type { AnyPgTable } from "drizzle-orm/pg-core";

let pool: Pool | undefined;

function getConnectionString(): string | undefined {
  // DATABASE_URL is the production database. TEST_DATABASE_URL is used by the
  // test suite and is only a fallback here so route handlers can reach the
  // test database when DATABASE_URL is not set (local development / tests).
  return process.env.DATABASE_URL ?? process.env.TEST_DATABASE_URL;
}

export function getPool() {
  if (!pool) {
    const connectionString = getConnectionString();
    if (!connectionString) {
      throw new Error(
        "DATABASE_URL is required (TEST_DATABASE_URL is used in tests)",
      );
    }
    pool = new Pool({ connectionString });
  }
  return pool;
}

export function getDb<T extends Record<string, AnyPgTable>>(schema: T) {
  try {
    return drizzle(getPool(), { schema });
  } catch {
    return undefined;
  }
}

export async function dbHealth(poolInstance: Pool = getPool()) {
  try {
    await poolInstance.query("SELECT 1");
    return { connected: true };
  } catch (error) {
    return {
      connected: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}
