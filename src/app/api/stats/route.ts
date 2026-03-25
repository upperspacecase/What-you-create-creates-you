import { NextResponse } from "next/server";
import { getStats } from "@/lib/db";

export async function GET() {
  try {
    const stats = getStats();
    return NextResponse.json(stats);
  } catch {
    return NextResponse.json({ total: 0, categories: {}, locations: {} });
  }
}
