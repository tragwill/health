import type { Database } from "./database.types";
import { getValidOuraToken } from "./ouraClient";
import { supabaseAdmin } from "./supabaseAdmin";

const OURA_API_BASE = "https://api.ouraring.com/v2/usercollection";
const MAX_PAGES = 10;

interface OuraCollectionResponse<T> {
  data?: T[];
  next_token?: string | null;
}

interface OuraDailySleepItem {
  day?: string;
  score?: number | null;
  [key: string]: unknown;
}

interface OuraSleepItem {
  day?: string;
  type?: string | null;
  total_sleep_duration?: number | null;
  deep_sleep_duration?: number | null;
  rem_sleep_duration?: number | null;
  average_hrv?: number | null;
  lowest_heart_rate?: number | null;
  [key: string]: unknown;
}

interface OuraDailyReadinessItem {
  day?: string;
  score?: number | null;
  temperature_deviation?: number | null;
  [key: string]: unknown;
}

interface OuraDailyActivityItem {
  day?: string;
  steps?: number | null;
  active_calories?: number | null;
  [key: string]: unknown;
}

export interface OuraSyncResult {
  syncedDays: number;
  startDate: string;
  endDate: string;
  syncedAt: string;
}

function formatDateUTC(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  return null;
}

function toInt(value: unknown): number | null {
  const num = toFiniteNumber(value);
  return num === null ? null : Math.round(num);
}

function secondsToMinutes(value: unknown): number | null {
  const seconds = toFiniteNumber(value);
  return seconds === null ? null : Math.round(seconds / 60);
}

async function fetchOuraCollection<T>(
  endpoint: string,
  accessToken: string,
  startDate: string,
  endDate: string
): Promise<T[]> {
  const items: T[] = [];
  let nextToken: string | null = null;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = new URL(`${OURA_API_BASE}/${endpoint}`);
    url.searchParams.set("start_date", startDate);
    url.searchParams.set("end_date", endDate);
    if (nextToken) {
      url.searchParams.set("next_token", nextToken);
    }

    const response = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `Oura API error on ${endpoint} (${response.status}): ${errorText || response.statusText}`
      );
    }

    const payload = (await response.json()) as OuraCollectionResponse<T>;
    if (Array.isArray(payload.data)) {
      items.push(...payload.data);
    }

    if (!payload.next_token) {
      break;
    }
    nextToken = payload.next_token;
  }

  return items;
}

export async function syncOuraData(lookbackDays = 7): Promise<OuraSyncResult> {
  const accessToken = await getValidOuraToken();

  const now = new Date();
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - lookbackDays);

  // Add 1 day to end_date so Oura's exclusive end_date on /sleep and UTC offsets
  // never drop the most recent night's data.
  const end = new Date(now);
  end.setUTCDate(end.getUTCDate() + 1);

  const startDate = formatDateUTC(start);
  const endDate = formatDateUTC(end);

  const [dailySleepItems, sleepItems, dailyReadinessItems, dailyActivityItems] =
    await Promise.all([
      fetchOuraCollection<OuraDailySleepItem>("daily_sleep", accessToken, startDate, endDate),
      fetchOuraCollection<OuraSleepItem>("sleep", accessToken, startDate, endDate),
      fetchOuraCollection<OuraDailyReadinessItem>(
        "daily_readiness",
        accessToken,
        startDate,
        endDate
      ),
      fetchOuraCollection<OuraDailyActivityItem>(
        "daily_activity",
        accessToken,
        startDate,
        endDate
      ),
    ]);

  const dailySleepByDay = new Map<string, OuraDailySleepItem>();
  for (const item of dailySleepItems) {
    if (item.day) {
      dailySleepByDay.set(item.day, item);
    }
  }

  const sleepSessionsByDay = new Map<string, OuraSleepItem[]>();
  const primaryLongSleepByDay = new Map<string, OuraSleepItem>();
  for (const item of sleepItems) {
    if (!item.day) continue;

    const existingSessions = sleepSessionsByDay.get(item.day) ?? [];
    existingSessions.push(item);
    sleepSessionsByDay.set(item.day, existingSessions);

    if (item.type === "long_sleep") {
      const currentPrimary = primaryLongSleepByDay.get(item.day);
      const currentDuration = toFiniteNumber(currentPrimary?.total_sleep_duration) ?? -1;
      const nextDuration = toFiniteNumber(item.total_sleep_duration) ?? 0;
      if (!currentPrimary || nextDuration >= currentDuration) {
        primaryLongSleepByDay.set(item.day, item);
      }
    }
  }

  const dailyReadinessByDay = new Map<string, OuraDailyReadinessItem>();
  for (const item of dailyReadinessItems) {
    if (item.day) {
      dailyReadinessByDay.set(item.day, item);
    }
  }

  const dailyActivityByDay = new Map<string, OuraDailyActivityItem>();
  for (const item of dailyActivityItems) {
    if (item.day) {
      dailyActivityByDay.set(item.day, item);
    }
  }

  const allDays = new Set<string>([
    ...dailySleepByDay.keys(),
    ...sleepSessionsByDay.keys(),
    ...dailyReadinessByDay.keys(),
    ...dailyActivityByDay.keys(),
  ]);

  const syncedAt = new Date().toISOString();
  const rows: Database["public"]["Tables"]["daily_logs"]["Insert"][] = Array.from(allDays)
    .sort()
    .map((day) => {
      const dailySleep = dailySleepByDay.get(day) ?? null;
      const sleepSessions = sleepSessionsByDay.get(day) ?? [];
      const longSleep = primaryLongSleepByDay.get(day) ?? null;
      const dailyReadiness = dailyReadinessByDay.get(day) ?? null;
      const dailyActivity = dailyActivityByDay.get(day) ?? null;

      return {
        log_date: day,
        sleep_score: toInt(dailySleep?.score),
        readiness_score: toInt(dailyReadiness?.score),
        total_sleep_minutes: secondsToMinutes(longSleep?.total_sleep_duration),
        deep_sleep_minutes: secondsToMinutes(longSleep?.deep_sleep_duration),
        rem_sleep_minutes: secondsToMinutes(longSleep?.rem_sleep_duration),
        avg_overnight_hrv: toFiniteNumber(longSleep?.average_hrv),
        lowest_resting_hr: toInt(longSleep?.lowest_heart_rate),
        temp_deviation: toFiniteNumber(dailyReadiness?.temperature_deviation),
        steps: toInt(dailyActivity?.steps),
        active_calories: toInt(dailyActivity?.active_calories),
        raw_payload: {
          daily_sleep: dailySleep,
          sleep: sleepSessions,
          daily_readiness: dailyReadiness,
          daily_activity: dailyActivity,
        },
        synced_at: syncedAt,
      };
    });

  if (rows.length > 0) {
    const { error } = await supabaseAdmin
      .from("daily_logs")
      .upsert(rows, { onConflict: "log_date" });

    if (error) {
      throw new Error(`Failed to upsert daily_logs: ${error.message}`);
    }
  }

  return {
    syncedDays: rows.length,
    startDate,
    endDate,
    syncedAt,
  };
}
