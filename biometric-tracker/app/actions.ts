"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedUser } from "@/lib/auth";
import { OuraNotConnectedError } from "@/lib/ouraClient";
import { syncOuraData } from "@/lib/ouraSync";

export interface SyncActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

export async function syncNowAction(): Promise<SyncActionState> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      status: "error",
      message: "Unauthorized. Please sign in again.",
    };
  }

  try {
    const result = await syncOuraData();
    revalidatePath("/");
    return {
      status: "success",
      message: `Synced ${result.syncedDays} ${result.syncedDays === 1 ? "day" : "days"}`,
    };
  } catch (error) {
    if (error instanceof OuraNotConnectedError) {
      return {
        status: "error",
        message: "Connect your Oura account before syncing.",
      };
    }

    console.error("Manual Oura sync failed:", error);
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Sync failed. Please try again.",
    };
  }
}
