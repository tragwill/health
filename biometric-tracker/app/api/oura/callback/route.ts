import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  OURA_STATE_COOKIE,
  exchangeOuraAuthorizationCode,
  upsertOuraTokens,
} from "@/lib/ouraClient";
import { syncOuraData } from "@/lib/ouraSync";

function isValidState(received: string | null, expected: string | undefined): boolean {
  if (!received || !expected) return false;
  const receivedBuf = Buffer.from(received, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (receivedBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(receivedBuf, expectedBuf);
}

function redirectWithClearedState(request: NextRequest, query?: Record<string, string>) {
  const destination = new URL("/", request.url);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      destination.searchParams.set(key, value);
    }
  }
  const response = NextResponse.redirect(destination);
  response.cookies.delete(OURA_STATE_COOKIE);
  return response;
}

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    const response = NextResponse.redirect(new URL("/login", request.url));
    response.cookies.delete(OURA_STATE_COOKIE);
    return response;
  }

  const searchParams = request.nextUrl.searchParams;
  const oauthError = searchParams.get("error");

  if (oauthError) {
    return redirectWithClearedState(request, { oura_error: oauthError });
  }

  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(OURA_STATE_COOKIE)?.value;

  if (!isValidState(state, expectedState)) {
    return redirectWithClearedState(request, { oura_error: "invalid_state" });
  }

  if (!code) {
    return redirectWithClearedState(request, { oura_error: "missing_code" });
  }

  try {
    const tokenResponse = await exchangeOuraAuthorizationCode(code);
    await upsertOuraTokens(tokenResponse);
  } catch (error) {
    console.error("Oura OAuth callback failed:", error);
    return redirectWithClearedState(request, { oura_error: "token_exchange_failed" });
  }

  try {
    await syncOuraData();
    return redirectWithClearedState(request, { oura_connected: "1" });
  } catch (error) {
    console.error("Oura initial sync failed after OAuth:", error);
    return redirectWithClearedState(request, {
      oura_connected: "1",
      sync_warning: "initial_sync_failed",
    });
  }
}
