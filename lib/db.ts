import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";

let pool: Pool | undefined;
let db: ReturnType<typeof drizzle> | undefined;

export function getDb() {
  if (!process.env.DATABASE_URL) {
    return undefined;
  }
  if (!db) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    db = drizzle(pool);
  }
  return db;
}

export async function dbHealth() {
  if (!process.env.DATABASE_URL) {
    return { connected: false, reason: "no DATABASE_URL" };
  }
  const p = pool ?? new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await p.query("SELECT 1");
    return { connected: true };
  } catch (error) {
    return {
      connected: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}
