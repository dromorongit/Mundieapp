import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Pool } from "pg";
import { GET as healthHandler } from "@/app/api/health/route";
import { dbHealth } from "@/lib/db";

vi.mock("@/lib/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db")>();
  return {
    ...actual,
    dbHealth: vi.fn(),
  };
});

const mockDbHealth = vi.mocked(dbHealth);

describe("api/health", () => {
  beforeEach(async () => {
    mockDbHealth.mockReset();
  });

  afterEach(async () => {
    mockDbHealth.mockReset();
  });

  it("returns 200 when the database is reachable", async () => {
    mockDbHealth.mockResolvedValue({ connected: true });

    const res = await healthHandler();
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      status: string;
      database: { connected: boolean };
    };
    expect(body.status).toBe("ok");
    expect(body.database.connected).toBe(true);
  });

  it("returns 503 when the database is unreachable", async () => {
    mockDbHealth.mockResolvedValue({
      connected: false,
      reason: "connect ECONNREFUSED",
    });

    const res = await healthHandler();
    expect(res.status).toBe(503);

    const body = (await res.json()) as {
      status: string;
      database: { connected: boolean; reason: string };
    };
    expect(body.status).toBe("degraded");
    expect(body.database.connected).toBe(false);
    expect(body.database.reason).toBe("connect ECONNREFUSED");
  });

  it("dbHealth reports disconnected for an unreachable database", async () => {
    const actual = await vi.importActual<typeof import("@/lib/db")>(
      "@/lib/db",
    );
    const badPool = new Pool({
      connectionString:
        "postgresql://postgres:postgres@127.0.0.1:9/nonexistent_db",
      connectionTimeoutMillis: 1500,
    });
    try {
      const health = await actual.dbHealth(badPool);
      expect(health.connected).toBe(false);
      expect(health.reason).toBeDefined();
    } finally {
      await badPool.end().catch(() => {});
    }
  });
});
