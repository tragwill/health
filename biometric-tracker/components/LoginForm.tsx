"use client";

import { useActionState, useState } from "react";
import {
  sendLoginCodeAction,
  signInWithPasswordAction,
  verifyLoginCodeAction,
  type PasswordSignInState,
  type SendCodeState,
  type VerifyCodeState,
} from "@/app/login/actions";

const initialPasswordState: PasswordSignInState = {
  status: "idle",
  message: null,
};

const initialSendState: SendCodeState = {
  status: "idle",
  email: "",
  message: null,
};

const initialVerifyState: VerifyCodeState = {
  status: "idle",
  message: null,
};

export function LoginForm() {
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [emailInput, setEmailInput] = useState("");
  const [showOtpStep, setShowOtpStep] = useState(false);

  const [passwordState, passwordAction, isSigningIn] = useActionState(
    signInWithPasswordAction,
    initialPasswordState
  );
  const [sendState, sendAction, isSending] = useActionState(
    sendLoginCodeAction,
    initialSendState
  );
  const [verifyState, verifyAction, isVerifying] = useActionState(
    verifyLoginCodeAction,
    initialVerifyState
  );

  const isCodeSent = sendState.status === "sent" || showOtpStep;
  const activeEmail = sendState.email || emailInput.trim().toLowerCase();

  return (
    <div className="flex flex-col gap-5">
      {mode === "password" ? (
        <form action={passwordAction} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-email"
              className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Email address
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              required
              placeholder="you@example.com"
              value={emailInput}
              onChange={(event) => setEmailInput(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-2 focus:outline-offset-2 focus:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-100 dark:focus:outline-zinc-100"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-password"
              className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Password
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="••••••••"
              className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-2 focus:outline-offset-2 focus:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-100 dark:focus:outline-zinc-100"
            />
          </div>

          <button
            type="submit"
            disabled={isSigningIn}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:focus-visible:outline-zinc-100"
          >
            {isSigningIn ? "Signing in…" : "Sign In"}
          </button>

          {passwordState.message && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {passwordState.message}
            </p>
          )}
        </form>
      ) : (
        <div className="flex flex-col gap-5">
          <form
            action={sendAction}
            onSubmit={() => {
              setShowOtpStep(false);
            }}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="magic-email"
                className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Email address
              </label>
              <input
                id="magic-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={emailInput}
                onChange={(event) => setEmailInput(event.target.value)}
                className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-2 focus:outline-offset-2 focus:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-100 dark:focus:outline-zinc-100"
              />
            </div>

            <button
              type="submit"
              disabled={isSending}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:focus-visible:outline-zinc-100"
            >
              {isSending
                ? "Sending sign-in email…"
                : sendState.status === "sent"
                  ? "Resend Sign-In Email"
                  : "Send Magic Link"}
            </button>

            {sendState.message && (
              <p
                role={sendState.status === "error" ? "alert" : "status"}
                aria-live="polite"
                className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                  sendState.status === "error"
                    ? "border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                    : "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                }`}
              >
                {sendState.message}
              </p>
            )}
          </form>

          {isCodeSent && activeEmail && (
            <div className="border-t border-zinc-200 pt-5 dark:border-zinc-800">
              <form action={verifyAction} className="flex flex-col gap-4">
                <input type="hidden" name="email" value={activeEmail} />

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="login-code"
                    className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
                  >
                    Or enter verification code
                  </label>
                  <input
                    id="login-code"
                    name="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6,8}"
                    maxLength={8}
                    required
                    placeholder="123456"
                    className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-base tracking-[0.25em] text-zinc-950 placeholder:tracking-normal placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-2 focus:outline-offset-2 focus:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-100 dark:focus:outline-zinc-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isVerifying}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-zinc-300 bg-white px-5 py-2.5 text-sm font-medium text-zinc-900 shadow-xs transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100"
                >
                  {isVerifying ? "Verifying code…" : "Verify Code"}
                </button>

                {verifyState.message && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    {verifyState.message}
                  </p>
                )}
              </form>
            </div>
          )}

          {!isCodeSent && (
            <button
              type="button"
              onClick={() => setShowOtpStep(true)}
              className="self-center text-xs font-medium text-zinc-500 underline-offset-4 hover:text-zinc-800 hover:underline dark:text-zinc-400 dark:hover:text-zinc-200"
            >
              Already have a code?
            </button>
          )}
        </div>
      )}

      <div className="border-t border-zinc-200 pt-4 text-center dark:border-zinc-800">
        <button
          type="button"
          onClick={() => setMode(mode === "password" ? "magic" : "password")}
          className="text-xs font-medium text-zinc-500 underline-offset-4 hover:text-zinc-900 hover:underline dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          {mode === "password"
            ? "Sign in with email link instead"
            : "Sign in with password instead"}
        </button>
      </div>
    </div>
  );
}
