"use client";

import { useActionState, useRef } from "react";
import {
  updatePasswordAction,
  type UpdatePasswordState,
} from "@/app/login/actions";

const initialState: UpdatePasswordState = {
  status: "idle",
  message: null,
};

interface PasswordDialogProps {
  email: string;
}

export function PasswordDialog({ email }: PasswordDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, formAction, isPending] = useActionState(
    updatePasswordAction,
    initialState
  );

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="inline-flex min-h-11 items-center justify-center rounded-full border border-zinc-200 bg-transparent px-4 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 dark:focus-visible:outline-zinc-100"
      >
        Password
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="set-password-title"
        onClick={(event) => {
          if (event.target === dialogRef.current) {
            dialogRef.current.close();
          }
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-zinc-200 bg-white p-6 text-zinc-950 shadow-xl backdrop:bg-black/50 backdrop:backdrop-blur-xs dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2
              id="set-password-title"
              className="text-lg font-semibold tracking-tight"
            >
              Set Account Password
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Sign in on your phone or computer anytime without waiting for
              magic-link emails.
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close"
            className="inline-flex size-8 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            ✕
          </button>
        </div>

        <form action={formAction} className="flex flex-col gap-4">
          <input
            type="email"
            name="username"
            autoComplete="username"
            value={email}
            readOnly
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new-password"
              className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              New password
            </label>
            <input
              id="new-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              placeholder="At least 8 characters"
              className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-2 focus:outline-offset-2 focus:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-100 dark:focus:outline-zinc-100"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="confirm-password"
              className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Confirm password
            </label>
            <input
              id="confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              placeholder="Re-enter password"
              className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-2 focus:outline-offset-2 focus:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-100 dark:focus:outline-zinc-100"
            />
          </div>

          {state.message && (
            <p
              role={state.status === "error" ? "alert" : "status"}
              aria-live="polite"
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                state.status === "error"
                  ? "border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                  : "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              }`}
            >
              {state.message}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-zinc-950 px-5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {isPending ? "Saving…" : "Save Password"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
