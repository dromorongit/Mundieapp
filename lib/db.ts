import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import type { AnyPgTable } from "drizzle-orm/pg-core";

let pool: Pool | undefined;

export function getPool() {
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
  }
  return pool;
}

export function getDb<T extends Record<string, AnyPgTable>>(schema: T) {
  if (!process.env.DATABASE_URL) {
    return undefined;
  }
  return drizzle(getPool(), { schema });
}

export async function dbHealth() {
  if (!process.env.DATABASE_URL) {
    return { connected: false, reason: "no DATABASE_URL" };
  }
  try {
    await getPool().query("SELECT 1");
    return { connected: true };
  } catch (error) {
    return {
      connected: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}
