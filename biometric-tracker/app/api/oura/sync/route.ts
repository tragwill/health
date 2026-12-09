import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { OuraNotConnectedError } from "@/lib/ouraClient";
import { syncOuraData } from "@/lib/ouraSync";

function isAuthorizedCronRequest(request: NextRequest): { ok: boolean; status: number; message: string } {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return { ok: false, status: 500, message: "CRON_SECRET is not configured." };
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, message: "Unauthorized" };
  }

  const providedToken = authHeader.slice("Bearer ".length);
  const expectedBuf = Buffer.from(cronSecret, "utf8");
  const providedBuf = Buffer.from(providedToken, "utf8");

  if (
    expectedBuf.length !== providedBuf.length ||
    !timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { ok: false, status: 401, message: "Unauthorized" };
  }

  return { ok: true, status: 200, message: "OK" };
}

async function handleSync(request: NextRequest) {
  const auth = isAuthorizedCronRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  try {
    const result = await syncOuraData();
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (error) {
    if (error instanceof OuraNotConnectedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Oura sync failed:", error);
    const message = error instanceof Error ? error.message : "Oura sync failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return handleSync(request);
}

export async function POST(request: NextRequest) {
  return handleSync(request);
}
