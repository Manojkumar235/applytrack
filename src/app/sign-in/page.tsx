"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { authClient } from "@/lib/auth/client";
import { MAX_PASSWORD_LENGTH, signInSchema } from "@/lib/auth/validation";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

const INPUT_CLASS =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Record<string, string[] | undefined>
  >({});

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    setFieldErrors({});

    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flattened = z.flattenError(parsed.error);
      setFieldErrors(flattened.fieldErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await authClient.signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        if (error.status === 429) {
          setFormError(
            "Too many attempts. Please wait a few minutes and try again."
          );
        } else if (
          error.status === 401 ||
          error.code === "INVALID_EMAIL_OR_PASSWORD"
        ) {
          setFormError("Invalid email or password.");
        } else {
          setFormError("Invalid email or password.");
        }
        setIsSubmitting(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setFormError("Unable to reach the server. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <Link
            href="/"
            className={`text-lg font-semibold tracking-tight text-slate-900 ${FOCUS_RING}`}
          >
            ApplyTrack
          </Link>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <h1 className="text-xl font-semibold text-slate-900">Sign in</h1>
          <p className="mt-1 text-sm text-slate-600">
            Access your private ApplyTrack ledger.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {formError && (
              <div
                role="alert"
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {formError}
              </div>
            )}

            <div>
              <label
                htmlFor="signin-email"
                className="block text-sm font-medium text-slate-700"
              >
                Email <span className="text-rose-600">*</span>
              </label>
              <input
                id="signin-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={INPUT_CLASS}
              />
              {fieldErrors.email?.[0] && (
                <p className="mt-1 text-xs text-rose-600">
                  {fieldErrors.email[0]}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="signin-password"
                className="block text-sm font-medium text-slate-700"
              >
                Password <span className="text-rose-600">*</span>
              </label>
              <input
                id="signin-password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={MAX_PASSWORD_LENGTH}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={INPUT_CLASS}
              />
              {fieldErrors.password?.[0] && (
                <p className="mt-1 text-xs text-rose-600">
                  {fieldErrors.password[0]}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 ${FOCUS_RING}`}
            >
              {isSubmitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            New to ApplyTrack?{" "}
            <Link
              href="/sign-up"
              className={`font-medium text-indigo-600 hover:text-indigo-700 hover:underline ${FOCUS_RING}`}
            >
              Create free account
            </Link>
          </p>
        </div>

        <p className="mt-4 text-center text-xs text-slate-500">
          <Link href="/" className={`hover:text-slate-700 ${FOCUS_RING}`}>
            &larr; Back to ApplyTrack home
          </Link>
        </p>
      </div>
    </div>
  );
}
