"use client";

import { useActionState } from "react";
import { syncNowAction, type SyncActionState } from "@/app/actions";

const initialState: SyncActionState = {
  status: "idle",
  message: null,
};

interface SyncButtonProps {
  disabled?: boolean;
}

export function SyncButton({ disabled = false }: SyncButtonProps) {
  const [state, formAction, isPending] = useActionState(syncNowAction, initialState);

  return (
    <div className="flex flex-col items-end gap-1.5">
      <form action={formAction}>
        <button
          type="submit"
          disabled={disabled || isPending}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 shadow-xs transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`size-4 ${isPending ? "animate-spin" : ""}`}
          >
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
          </svg>
          <span>{isPending ? "Syncing…" : "Sync Now"}</span>
        </button>
      </form>

      {state.message && (
        <p
          role="status"
          aria-live="polite"
          className={`text-xs font-medium ${
            state.status === "error"
              ? "text-rose-600 dark:text-rose-400"
              : "text-emerald-700 dark:text-emerald-400"
          }`}
        >
          {state.message}
        </p>
      )}
    </div>
  );
}
