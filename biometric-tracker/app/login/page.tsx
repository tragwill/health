import { Suspense } from "react";
import { connection } from "next/server";
import { LoginForm } from "@/components/LoginForm";

type SearchParams = Record<string, string | string[] | undefined>;

function getFirstParam(
  params: SearchParams,
  key: string
): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

function getAuthErrorMessage(code: string): string {
  switch (code) {
    case "unauthorized":
      return "Access is restricted to authorized accounts only.";
    case "link_expired":
      return "That sign-in link has expired or was already used. Request a new one below.";
    case "missing_token":
      return "Invalid sign-in link. Request a fresh link or code below.";
    case "auth_not_configured":
      return "Supabase Auth publishable key (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) is not configured yet.";
    default:
      return "Sign-in could not be completed. Please try again.";
  }
}

async function LoginBanner({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<SearchParams>;
}) {
  await connection();
  const params = await searchParamsPromise;
  const error = getFirstParam(params, "error");

  if (!error) return null;

  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
    >
      {getAuthErrorMessage(error)}
    </div>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <main className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6 flex flex-col gap-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Private Dashboard
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Biometric Tracker
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Sign in with your authorized email to view Oura metrics.
          </p>
        </div>

        <div className="mb-5">
          <Suspense fallback={null}>
            <LoginBanner searchParamsPromise={searchParams} />
          </Suspense>
        </div>

        <LoginForm />
      </main>
    </div>
  );
}
