import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@/lib/auth/schema";

// Load TEST_DATABASE_URL from .env (vitest does not populate process.env from
// .env files). Existing environment variables take precedence.
function loadDotenv(filePath: string): void {
  try {
    const content = readFileSync(filePath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (key && !(key in process.env)) {
        process.env[key] = value;
      }
    }
  } catch {
    // No .env file: environment variables are expected to be set directly.
  }
}

loadDotenv(".env");

const TEST_DB_URL = process.env.TEST_DATABASE_URL;

if (!TEST_DB_URL) {
  throw new Error(
    "TEST_DATABASE_URL is required to run tests. Never use DATABASE_URL.",
  );
}

if (process.env.DATABASE_URL && TEST_DB_URL === process.env.DATABASE_URL) {
  throw new Error(
    "Refusing to run tests: TEST_DATABASE_URL must not equal DATABASE_URL.",
  );
}

const pool = new Pool({ connectionString: TEST_DB_URL });
const db = drizzle(pool, { schema });

export { db, pool };

const MIGRATIONS_FOLDER = "./drizzle/migrations";

let migrationPromise: Promise<void> | null = null;

export async function ensureMigrated() {
  if (!migrationPromise) {
    migrationPromise = setupTestDatabase();
  }
  await migrationPromise;
}

export async function setupTestDatabase() {
  // Apply the migration SQL files in order against the test database.
  // drizzle-orm's programmatic migrator requires a meta/_journal.json that
  // only drizzle-kit generate produces, so the SQL is applied directly and
  // tracked in a local _schema_migrations table.
  const files = readdirSync(MIGRATIONS_FOLDER)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  await pool.query(
    `CREATE TABLE IF NOT EXISTS _schema_migrations (
      name TEXT PRIMARY KEY
    )`,
  );

  const applied = await pool.query("SELECT name FROM _schema_migrations");
  const appliedNames = new Set(applied.rows.map((row) => row.name));

  for (const file of files) {
    if (appliedNames.has(file)) continue;
    const sql = readFileSync(path.join(MIGRATIONS_FOLDER, file), "utf8");
    await pool.query(sql);
    await pool.query("INSERT INTO _schema_migrations (name) VALUES ($1)", [
      file,
    ]);
  }
}

export async function truncateTables() {
  await ensureMigrated();
  // Truncate all tables in reverse dependency order
  await pool.query("TRUNCATE TABLE sessions, rate_limits, users RESTART IDENTITY CASCADE");
}

export async function teardownTestDatabase() {
  await pool.end();
}
