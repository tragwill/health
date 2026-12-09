import { Suspense } from "react";
import { connection } from "next/server";
import { signOutAction } from "@/app/login/actions";
import { PasswordDialog } from "@/components/PasswordDialog";
import { SyncButton } from "@/components/SyncButton";
import { requireAuthenticatedUser } from "@/lib/auth";
import type { DailyLogRow } from "@/lib/database.types";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type SearchParams = Record<string, string | string[] | undefined>;

function getFirstParam(
  params: SearchParams,
  key: string
): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

function formatDuration(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return "—";
  const rounded = Math.max(0, Math.round(minutes));
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours === 0) return `${mins}m`;
  return `${hours}h ${mins}m`;
}

function formatMinutes(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return "—";
  return `${Math.round(minutes)}m`;
}

function formatHrv(hrv: number | null): string {
  if (hrv === null || !Number.isFinite(hrv)) return "—";
  return Number.isInteger(hrv) ? `${hrv} ms` : `${hrv.toFixed(1)} ms`;
}

function formatHr(hr: number | null): string {
  if (hr === null || !Number.isFinite(hr)) return "—";
  return `${Math.round(hr)} bpm`;
}

function formatSteps(steps: number | null): string {
  if (steps === null || !Number.isFinite(steps)) return "—";
  return Math.round(steps).toLocaleString("en-US");
}

function formatTempDeviation(temp: number | null): string | null {
  if (temp === null || !Number.isFinite(temp)) return null;
  const sign = temp > 0 ? "+" : "";
  return `${sign}${temp.toFixed(1)}°C`;
}

function formatLogDate(isoDate: string): { short: string; weekday: string } {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return { short: isoDate, weekday: "" };
  }
  const [year, month, day] = parts;
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const short = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(utcDate);
  const weekday = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "UTC",
  }).format(utcDate);
  return { short, weekday };
}

function formatSyncedAt(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(date);
}

function getScoreBadgeClasses(score: number | null): string {
  if (score === null) {
    return "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400";
  }
  if (score >= 85) {
    return "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20";
  }
  if (score >= 70) {
    return "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20";
  }
  return "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20";
}

function getScoreAccentText(score: number | null): string {
  if (score === null) return "text-zinc-400 dark:text-zinc-500";
  if (score >= 85) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 70) return "text-sky-600 dark:text-sky-400";
  return "text-amber-600 dark:text-amber-400";
}

function getOAuthErrorMessage(code: string): string {
  switch (code) {
    case "invalid_state":
      return "OAuth state validation failed. Please try connecting Oura again.";
    case "missing_code":
      return "Oura did not return an authorization code. Please try again.";
    case "token_exchange_failed":
      return "Could not complete Oura token exchange. Verify Oura credentials and redirect URI.";
    case "access_denied":
      return "Oura authorization was cancelled.";
    default:
      return `Oura connection error: ${code}`;
  }
}

interface DashboardData {
  isConnected: boolean;
  logs: DailyLogRow[];
  loadError: string | null;
}

async function fetchDashboardData(): Promise<DashboardData> {
  try {
    const [tokenResult, logsResult] = await Promise.all([
      supabaseAdmin
        .from("oura_tokens")
        .select("id, updated_at")
        .eq("id", 1)
        .maybeSingle(),
      supabaseAdmin
        .from("daily_logs")
        .select(
          "log_date, sleep_score, readiness_score, total_sleep_minutes, deep_sleep_minutes, rem_sleep_minutes, avg_overnight_hrv, lowest_resting_hr, temp_deviation, steps, active_calories, raw_payload, synced_at"
        )
        .order("log_date", { ascending: false })
        .limit(14),
    ]);

    if (tokenResult.error) {
      throw new Error(`oura_tokens query failed: ${tokenResult.error.message}`);
    }
    if (logsResult.error) {
      throw new Error(`daily_logs query failed: ${logsResult.error.message}`);
    }

    return {
      isConnected: Boolean(tokenResult.data),
      logs: logsResult.data ?? [],
      loadError: null,
    };
  } catch (error) {
    console.error("Failed to load dashboard data:", error);
    return {
      isConnected: false,
      logs: [],
      loadError:
        error instanceof Error
          ? error.message
          : "Unable to load biometric data from Supabase.",
    };
  }
}

async function DashboardContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<SearchParams>;
}) {
  await connection();
  const user = await requireAuthenticatedUser();

  const [params, { isConnected, logs, loadError }] = await Promise.all([
    searchParamsPromise,
    fetchDashboardData(),
  ]);

  const ouraError = getFirstParam(params, "oura_error");
  const ouraConnected = getFirstParam(params, "oura_connected") === "1";
  const syncWarning = getFirstParam(params, "sync_warning");

  const latest = logs[0] ?? null;
  const latestDateLabel = latest ? formatLogDate(latest.log_date) : null;
  const tempDeviationLabel = latest
    ? formatTempDeviation(latest.temp_deviation)
    : null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-6 sm:px-6 sm:py-10">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-start sm:justify-between dark:border-zinc-800">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50">
              Biometric Tracker
            </h1>
            {isConnected ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-emerald-500"
                />
                Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-600 ring-1 ring-inset ring-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-zinc-400"
                />
                Not Connected
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Oura Ring daily sleep, readiness, and activity pipeline
            {latest?.synced_at ? (
              <span className="block sm:inline">
                <span className="hidden sm:inline"> · </span>
                Last synced {formatSyncedAt(latest.synced_at)}
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-start gap-2.5 sm:justify-end">
          {!isConnected && (
            <a
              href="/api/oura/connect"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-zinc-950 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:focus-visible:outline-zinc-100"
            >
              Connect Oura
            </a>
          )}
          <SyncButton disabled={!isConnected} />
          <PasswordDialog email={user.email} />
          <form action={signOutAction}>
            <button
              type="submit"
              title={`Signed in as ${user.email}`}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-zinc-200 bg-transparent px-4 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 dark:focus-visible:outline-zinc-100"
            >
              Sign Out
            </button>
          </form>
        </div>
      </header>

      {/* Status banners */}
      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <p className="font-medium">Unable to load data from Supabase</p>
          <p className="mt-0.5 text-xs opacity-90">{loadError}</p>
        </div>
      )}

      {ouraError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {getOAuthErrorMessage(ouraError)}
        </div>
      )}

      {ouraConnected && !ouraError && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          {syncWarning
            ? "Oura Ring connected, but the initial data sync failed. Tap Sync Now to retry."
            : "Oura Ring connected and initial 7-day sync completed."}
        </div>
      )}

      <main className="flex flex-col gap-8">
        {/* Latest Night Summary */}
        <section aria-labelledby="latest-night-heading" className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="latest-night-heading"
              className="text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Latest Night Summary
            </h2>
            {latest && latestDateLabel && (
              <time
                dateTime={latest.log_date}
                className="text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                {latestDateLabel.weekday}, {latestDateLabel.short}
              </time>
            )}
          </div>

          {latest ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {/* Sleep Score */}
              <article className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Sleep Score
                </h3>
                <p
                  className={`font-mono text-3xl font-semibold tracking-tight tabular-nums ${getScoreAccentText(
                    latest.sleep_score
                  )}`}
                >
                  {latest.sleep_score ?? "—"}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  out of 100
                </p>
              </article>

              {/* Readiness Score */}
              <article className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Readiness Score
                </h3>
                <p
                  className={`font-mono text-3xl font-semibold tracking-tight tabular-nums ${getScoreAccentText(
                    latest.readiness_score
                  )}`}
                >
                  {latest.readiness_score ?? "—"}
                </p>
                <p className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                  {tempDeviationLabel ? `Temp ${tempDeviationLabel}` : "out of 100"}
                </p>
              </article>

              {/* Total Sleep */}
              <article className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Total Sleep
                </h3>
                <p className="font-mono text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
                  {formatDuration(latest.total_sleep_minutes)}
                </p>
                <p className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                  Deep {formatMinutes(latest.deep_sleep_minutes)} · REM{" "}
                  {formatMinutes(latest.rem_sleep_minutes)}
                </p>
              </article>

              {/* Overnight HRV */}
              <article className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Overnight HRV
                </h3>
                <p className="font-mono text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
                  {formatHrv(latest.avg_overnight_hrv)}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Average rMSSD
                </p>
              </article>

              {/* Lowest Resting HR */}
              <article className="col-span-2 flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:col-span-1 dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Lowest Resting HR
                </h3>
                <p className="font-mono text-3xl font-semibold tracking-tight text-zinc-950 tabular-nums dark:text-zinc-50">
                  {formatHr(latest.lowest_resting_hr)}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Overnight nadir
                </p>
              </article>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-10 text-center dark:border-zinc-700 dark:bg-zinc-900/50">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {isConnected
                  ? "No biometric logs synced yet."
                  : "Connect your Oura Ring to start syncing daily metrics."}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {isConnected
                  ? "Use Sync Now above to pull the last 7 days from Oura."
                  : "Once connected, your sleep, readiness, HRV, and activity data will appear here."}
              </p>
            </div>
          )}
        </section>

        {/* Recent History (Last 14 Days) */}
        <section aria-labelledby="recent-history-heading" className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="recent-history-heading"
              className="text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Recent History (Last 14 Days)
            </h2>
            <span className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
              {logs.length} {logs.length === 1 ? "day" : "days"}
            </span>
          </div>

          {logs.length > 0 ? (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="recent-history-heading"
              className="history-table-wrapper rounded-2xl sm:border sm:border-zinc-200 sm:bg-white sm:shadow-xs dark:sm:border-zinc-800 dark:sm:bg-zinc-900"
            >
              <table className="history-table text-sm">
                <caption className="sr-only">
                  Daily Oura Ring biometric metrics for the last 14 days
                </caption>
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
                    <th scope="col" className="px-4 py-3">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Sleep
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Readiness
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Deep / REM
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      HRV
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Steps
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {logs.map((row) => {
                    const formattedDate = formatLogDate(row.log_date);
                    return (
                      <tr
                        key={row.log_date}
                        className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                      >
                        <th
                          scope="row"
                          className="whitespace-nowrap px-4 py-3.5 text-left font-medium text-zinc-950 dark:text-zinc-50"
                        >
                          <time dateTime={row.log_date} className="inline-flex items-baseline gap-2">
                            <span>{formattedDate.short}</span>
                            <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                              {formattedDate.weekday}
                            </span>
                          </time>
                        </th>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                          <span
                            className={`inline-flex min-w-10 items-center justify-center rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${getScoreBadgeClasses(
                              row.sleep_score
                            )}`}
                          >
                            {row.sleep_score ?? "—"}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                          <span
                            className={`inline-flex min-w-10 items-center justify-center rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${getScoreBadgeClasses(
                              row.readiness_score
                            )}`}
                          >
                            {row.readiness_score ?? "—"}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs text-zinc-700 tabular-nums dark:text-zinc-300">
                          {formatMinutes(row.deep_sleep_minutes)} /{" "}
                          {formatMinutes(row.rem_sleep_minutes)}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs text-zinc-700 tabular-nums dark:text-zinc-300">
                          {formatHrv(row.avg_overnight_hrv)}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs text-zinc-700 tabular-nums dark:text-zinc-300">
                          {formatSteps(row.steps)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-200 bg-white px-6 py-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              Recent history will populate once daily Oura metrics are synced.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading biometric dashboard"
      className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-6 sm:px-6 sm:py-10"
    >
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
        <div className="flex flex-col gap-2">
          <div className="h-8 w-52 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-4 w-72 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        </div>
        <div className="h-11 w-32 animate-pulse rounded-full bg-zinc-200 dark:bg-zinc-800" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-32 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
          />
        ))}
      </div>

      <div className="h-80 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
    </div>
  );
}

export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
