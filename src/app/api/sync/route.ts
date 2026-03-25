import { NextResponse } from "next/server";
import { syncFromReadwise } from "@/lib/sync";

export async function POST() {
  const token = process.env.READWISE_TOKEN;
  if (!token) {
    return NextResponse.json(
      { error: "READWISE_TOKEN not set" },
      { status: 500 },
    );
  }

  try {
    const logs: string[] = [];
    const result = await syncFromReadwise(token, (msg) => logs.push(msg));
    return NextResponse.json({ ...result, logs });
  } catch (err) {
    return NextResponse.json(
      { error: String(err) },
      { status: 500 },
    );
  }
}
