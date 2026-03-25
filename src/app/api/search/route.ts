import { NextRequest, NextResponse } from "next/server";
import { search } from "@/lib/db";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const query = params.get("q")?.trim() || "";
  const category = params.get("category")?.trim() || "";
  const limit = Math.min(parseInt(params.get("limit") || "50", 10), 200);
  const offset = parseInt(params.get("offset") || "0", 10);

  try {
    const results = search(query, category, limit, offset);
    return NextResponse.json(results);
  } catch {
    return NextResponse.json([]);
  }
}
