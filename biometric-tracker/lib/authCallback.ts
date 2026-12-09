import type { EmailOtpType } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAuthServerClient, isAllowedEmail } from "./auth";

const VALID_OTP_TYPES = new Set<EmailOtpType>([
  "email",
  "magiclink",
  "signup",
  "invite",
  "recovery",
  "email_change",
]);

export async function handleSupabaseAuthCallback(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");

  const loginUrl = new URL("/login", request.url);

  try {
    const supabase = await createSupabaseAuthServerClient();

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        loginUrl.searchParams.set("error", "link_expired");
        return NextResponse.redirect(loginUrl);
      }
    } else if (
      tokenHash &&
      rawType &&
      VALID_OTP_TYPES.has(rawType as EmailOtpType)
    ) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: rawType as EmailOtpType,
      });
      if (error) {
        loginUrl.searchParams.set("error", "link_expired");
        return NextResponse.redirect(loginUrl);
      }
    } else {
      loginUrl.searchParams.set("error", "missing_token");
      return NextResponse.redirect(loginUrl);
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user || !isAllowedEmail(user.email)) {
      await supabase.auth.signOut().catch(() => {});
      loginUrl.searchParams.set("error", "unauthorized");
      return NextResponse.redirect(loginUrl);
    }

    return NextResponse.redirect(new URL("/", request.url));
  } catch (error) {
    console.error("Supabase auth callback error:", error);
    loginUrl.searchParams.set("error", "auth_failed");
    return NextResponse.redirect(loginUrl);
  }
}
