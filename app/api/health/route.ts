import { NextResponse } from "next/server";
import { dbHealth } from "@/lib/db";

export async function GET() {
  const database = await dbHealth();
  return NextResponse.json({
    status: database.connected ? "ok" : "degraded",
    database,
  });
}
