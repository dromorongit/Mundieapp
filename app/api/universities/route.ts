import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { universities } from "@/lib/universities/schema";

export async function GET() {
  const db = getDb({ universities });
  if (!db) {
    return NextResponse.json(
      { error: "Database not available" },
      { status: 500 },
    );
  }

  const list = await db.query.universities.findMany({
    columns: { id: true, name: true },
    orderBy: (fields, { asc: ascField }) => ascField(fields.name),
  });

  return NextResponse.json({ universities: list });
}
