import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import type { AnyPgTable } from "drizzle-orm/pg-core";

let pool: Pool | undefined;

function getConnectionString(): string | undefined {
  return process.env.DATABASE_URL;
}

export function getPool() {
  if (!pool) {
    const connectionString = getConnectionString();
    if (!connectionString) {
    throw new Error("DATABASE_URL is required");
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
