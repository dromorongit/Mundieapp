import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@/lib/auth/schema";
import { migrate } from "drizzle-orm/node-postgres/migrator";

const TEST_DB_URL = process.env.TEST_DATABASE_URL;

if (!TEST_DB_URL) {
  throw new Error(
    "TEST_DATABASE_URL is required to run tests. Never use DATABASE_URL.",
  );
}

const pool = new Pool({ connectionString: TEST_DB_URL });
const db = drizzle(pool, { schema });

export { db, pool };

export async function setupTestDatabase() {
  // Run migrations against the test database
  await migrate(db, { migrationsFolder: "./drizzle/migrations" });
}

export async function truncateTables() {
  // Truncate all tables in reverse dependency order
  await pool.query("TRUNCATE TABLE sessions, rate_limits, users RESTART IDENTITY CASCADE");
}

export async function teardownTestDatabase() {
  await pool.end();
}
