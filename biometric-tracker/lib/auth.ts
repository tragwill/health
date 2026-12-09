import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const DEFAULT_ALLOWED_EMAIL = "trevjaywilliams@gmail.com";

export function getAllowedEmail(): string {
  return (process.env.ALLOWED_EMAIL ?? DEFAULT_ALLOWED_EMAIL)
    .trim()
    .toLowerCase();
}

export function isAllowedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === getAllowedEmail();
}

export function getSupabaseAuthConfig(): {
  url: string;
  publishableKey: string;
} {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url) {
    throw new Error("Missing environment variable: NEXT_PUBLIC_SUPABASE_URL");
  }

  if (!publishableKey) {
    throw new Error(
      "Missing environment variable: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
    );
  }

  return { url, publishableKey };
}

export async function createSupabaseAuthServerClient() {
  const cookieStore = await cookies();
  const { url, publishableKey } = getSupabaseAuthConfig();

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component where mutating cookies is not allowed;
          // proxy.ts handles refreshing session cookies on requests.
        }
      },
    },
  });
}

export interface AuthenticatedUser {
  id: string;
  email: string;
}

/**
 * Verifies the active Supabase Auth user against the Auth server via getUser()
 * and enforces the single-user email allowlist.
 */
export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const supabase = await createSupabaseAuthServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user || !user.email) {
    return null;
  }

  if (!isAllowedEmail(user.email)) {
    await supabase.auth.signOut().catch(() => {});
    return null;
  }

  return {
    id: user.id,
    email: user.email,
  };
}

export async function requireAuthenticatedUser(): Promise<AuthenticatedUser> {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}
