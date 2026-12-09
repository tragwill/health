"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  createSupabaseAuthServerClient,
  getAuthenticatedUser,
  isAllowedEmail,
} from "@/lib/auth";

export interface PasswordSignInState {
  status: "idle" | "error";
  message: string | null;
}

export interface SendCodeState {
  status: "idle" | "sent" | "error";
  email: string;
  message: string | null;
}

export interface VerifyCodeState {
  status: "idle" | "error";
  message: string | null;
}

export interface UpdatePasswordState {
  status: "idle" | "success" | "error";
  message: string | null;
}

async function getRequestOrigin(): Promise<string | undefined> {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  if (!host) return undefined;
  const proto =
    headerStore.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1")
      ? "http"
      : "https");
  return `${proto}://${host}`;
}

export async function signInWithPasswordAction(
  _prevState: PasswordSignInState,
  formData: FormData
): Promise<PasswordSignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return {
      status: "error",
      message: "Enter both your email and password.",
    };
  }

  if (!isAllowedEmail(email)) {
    return {
      status: "error",
      message: "Access is restricted to authorized accounts only.",
    };
  }

  let signedIn = false;
  let errorMessage: string | null = null;

  try {
    const supabase = await createSupabaseAuthServerClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      errorMessage = error.message;
    } else {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || !isAllowedEmail(user.email)) {
        await supabase.auth.signOut().catch(() => {});
        errorMessage = "Access is restricted to authorized accounts only.";
      } else {
        signedIn = true;
      }
    }
  } catch (error) {
    errorMessage =
      error instanceof Error ? error.message : "Unable to sign in.";
  }

  if (signedIn) {
    redirect("/");
  }

  return {
    status: "error",
    message: errorMessage ?? "Invalid email or password.",
  };
}

export async function sendLoginCodeAction(
  _prevState: SendCodeState,
  formData: FormData
): Promise<SendCodeState> {
  const rawEmail = String(formData.get("email") ?? "").trim().toLowerCase();

  if (!rawEmail) {
    return {
      status: "error",
      email: "",
      message: "Please enter your email address.",
    };
  }

  // Enforce allowlist before calling Supabase so unauthorized addresses never receive emails or create users.
  if (!isAllowedEmail(rawEmail)) {
    return {
      status: "error",
      email: rawEmail,
      message: "Access is restricted to authorized accounts only.",
    };
  }

  try {
    const supabase = await createSupabaseAuthServerClient();
    const origin = await getRequestOrigin();

    const { error } = await supabase.auth.signInWithOtp({
      email: rawEmail,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: origin ? `${origin}/auth/callback` : undefined,
      },
    });

    if (error) {
      return {
        status: "error",
        email: rawEmail,
        message: error.message,
      };
    }

    return {
      status: "sent",
      email: rawEmail,
      message: "Sign-in email sent. Click the magic link or enter the code below.",
    };
  } catch (error) {
    return {
      status: "error",
      email: rawEmail,
      message:
        error instanceof Error
          ? error.message
          : "Unable to send sign-in email. Check Supabase Auth configuration.",
    };
  }
}

export async function verifyLoginCodeAction(
  _prevState: VerifyCodeState,
  formData: FormData
): Promise<VerifyCodeState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const token = String(formData.get("code") ?? "").trim().replace(/\s+/g, "");

  if (!isAllowedEmail(email)) {
    return {
      status: "error",
      message: "Access is restricted to authorized accounts only.",
    };
  }

  if (!token || token.length < 6) {
    return {
      status: "error",
      message: "Enter the verification code from your email.",
    };
  }

  let verified = false;
  let errorMessage: string | null = null;

  try {
    const supabase = await createSupabaseAuthServerClient();
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: "email",
    });

    if (error) {
      errorMessage = error.message;
    } else {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || !isAllowedEmail(user.email)) {
        await supabase.auth.signOut().catch(() => {});
        errorMessage = "Access is restricted to authorized accounts only.";
      } else {
        verified = true;
      }
    }
  } catch (error) {
    errorMessage =
      error instanceof Error ? error.message : "Failed to verify code.";
  }

  if (verified) {
    redirect("/");
  }

  return {
    status: "error",
    message: errorMessage ?? "Invalid or expired verification code.",
  };
}

export async function updatePasswordAction(
  _prevState: UpdatePasswordState,
  formData: FormData
): Promise<UpdatePasswordState> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      status: "error",
      message: "Unauthorized. Please sign in again.",
    };
  }

  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (password.length < 8) {
    return {
      status: "error",
      message: "Password must be at least 8 characters.",
    };
  }

  if (password !== confirmPassword) {
    return {
      status: "error",
      message: "Passwords do not match.",
    };
  }

  try {
    const supabase = await createSupabaseAuthServerClient();
    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      return {
        status: "error",
        message: error.message,
      };
    }

    return {
      status: "success",
      message: "Password saved. You can now sign in with password on any device.",
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Unable to update password.",
    };
  }
}

export async function signOutAction(): Promise<void> {
  try {
    const supabase = await createSupabaseAuthServerClient();
    await supabase.auth.signOut();
  } catch (error) {
    console.error("Sign out failed:", error);
  }
  redirect("/login");
}
