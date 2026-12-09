import { supabaseAdmin } from "./supabaseAdmin";

const OURA_TOKEN_URL = "https://api.ouraring.com/oauth/token";
const TOKEN_ROW_ID = 1;
const REFRESH_BUFFER_MS = 5 * 60 * 1000; // 5 minutes
export const OURA_STATE_COOKIE = "oura_oauth_state";

export interface OuraTokenResponse {
  token_type: string;
  access_token: string;
  expires_in: number;
  refresh_token: string;
}

export class OuraNotConnectedError extends Error {
  constructor(message = "Oura account is not connected.") {
    super(message);
    this.name = "OuraNotConnectedError";
  }
}

function getOuraOAuthConfig() {
  const clientId = process.env.OURA_CLIENT_ID;
  const clientSecret = process.env.OURA_CLIENT_SECRET;
  const redirectUri = process.env.OURA_REDIRECT_URI;

  if (!clientId) {
    throw new Error("Missing environment variable: OURA_CLIENT_ID");
  }
  if (!clientSecret) {
    throw new Error("Missing environment variable: OURA_CLIENT_SECRET");
  }
  if (!redirectUri) {
    throw new Error("Missing environment variable: OURA_REDIRECT_URI");
  }

  return { clientId, clientSecret, redirectUri };
}

export async function exchangeOuraAuthorizationCode(
  code: string
): Promise<OuraTokenResponse> {
  const { clientId, clientSecret, redirectUri } = getOuraOAuthConfig();

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
  });

  const response = await fetch(OURA_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
    cache: "no-store",
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `Oura token exchange failed (${response.status}): ${errorText || response.statusText}`
    );
  }

  const data = (await response.json()) as Partial<OuraTokenResponse>;
  if (!data.access_token || !data.refresh_token || typeof data.expires_in !== "number") {
    throw new Error("Oura token exchange returned an incomplete token payload.");
  }

  return {
    token_type: data.token_type ?? "Bearer",
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
  };
}

export async function upsertOuraTokens(token: OuraTokenResponse): Promise<void> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + token.expires_in * 1000).toISOString();

  const { error } = await supabaseAdmin.from("oura_tokens").upsert(
    {
      id: TOKEN_ROW_ID,
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      expires_at: expiresAt,
      updated_at: now.toISOString(),
    },
    { onConflict: "id" }
  );

  if (error) {
    throw new Error(`Failed to persist Oura tokens: ${error.message}`);
  }
}

let inFlightRefresh: Promise<string> | null = null;

async function refreshStoredOuraToken(currentRefreshToken: string): Promise<string> {
  const { clientId, clientSecret } = getOuraOAuthConfig();

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: currentRefreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });

  const response = await fetch(OURA_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
    cache: "no-store",
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `Oura token refresh failed (${response.status}): ${errorText || response.statusText}`
    );
  }

  const data = (await response.json()) as Partial<OuraTokenResponse>;
  if (!data.access_token || !data.refresh_token || typeof data.expires_in !== "number") {
    throw new Error("Oura token refresh returned an incomplete token payload.");
  }

  // Oura refresh tokens are single-use; persist the rotated refresh_token immediately.
  await upsertOuraTokens({
    token_type: data.token_type ?? "Bearer",
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
  });

  return data.access_token;
}

/**
 * Reads row id=1 from `oura_tokens`, automatically refreshes the token if expired
 * or within 5 minutes of expiring, persists the rotated single-use refresh token,
 * and returns a valid Bearer access token.
 */
export async function getValidOuraToken(): Promise<string> {
  const { data: tokenRow, error } = await supabaseAdmin
    .from("oura_tokens")
    .select("id, access_token, refresh_token, expires_at")
    .eq("id", TOKEN_ROW_ID)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to read Oura tokens: ${error.message}`);
  }

  if (!tokenRow) {
    throw new OuraNotConnectedError();
  }

  const expiresAtMs = new Date(tokenRow.expires_at).getTime();
  const isExpiringSoon =
    Number.isNaN(expiresAtMs) || Date.now() >= expiresAtMs - REFRESH_BUFFER_MS;

  if (!isExpiringSoon) {
    return tokenRow.access_token;
  }

  if (!inFlightRefresh) {
    inFlightRefresh = refreshStoredOuraToken(tokenRow.refresh_token).finally(() => {
      inFlightRefresh = null;
    });
  }

  return inFlightRefresh;
}
