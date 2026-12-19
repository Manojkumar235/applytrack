"use client";

import { useEffect, useState } from "react";
import type { WelcomeEmailStatusDto } from "@/lib/email/types";

interface WelcomeEmailBannerProps {
  initialStatus: WelcomeEmailStatusDto;
  onUnauthorized: () => void;
}

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

interface ResendApiResponse {
  ok?: boolean;
  code?: string;
  message?: string;
  retryAfterSeconds?: number;
  status?: WelcomeEmailStatusDto;
}

export function WelcomeEmailBanner({
  initialStatus,
  onUnauthorized,
}: WelcomeEmailBannerProps) {
  const [status, setStatus] = useState<WelcomeEmailStatusDto>(initialStatus);
  const [secondsLeft, setSecondsLeft] = useState<number>(
    initialStatus.retryAfterSeconds
  );
  const [dismissed, setDismissed] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "info" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [secondsLeft]);

  const shouldShow =
    !dismissed &&
    (status.status === "pending" ||
      status.status === "failed" ||
      feedback?.tone === "success");

  if (!shouldShow) {
    return null;
  }

  async function handleResend() {
    if (isSending || secondsLeft > 0 || status.dailyRemaining <= 0) {
      return;
    }

    setIsSending(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/welcome-email/resend", {
        method: "POST",
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await response.json()) as ResendApiResponse;
      if (data.status) {
        setStatus(data.status);
        setSecondsLeft(data.retryAfterSeconds ?? data.status.retryAfterSeconds);
      }

      if (response.status === 200 && data.code === "SENT") {
        setFeedback({
          tone: "success",
          text: data.message || "Welcome email sent.",
        });
      } else if (data.code === "COOLDOWN_ACTIVE") {
        const waitSec =
          data.retryAfterSeconds ?? data.status?.retryAfterSeconds ?? 60;
        setSecondsLeft(waitSec);
        setFeedback({
          tone: "info",
          text: `Please wait ${waitSec}s before requesting another welcome email.`,
        });
      } else if (data.code === "USER_DAILY_CAP_REACHED") {
        setFeedback({
          tone: "error",
          text: "Daily welcome email limit reached. Try again tomorrow.",
        });
      } else if (data.code === "GLOBAL_CAP_REACHED") {
        setFeedback({
          tone: "error",
          text: "Welcome email delivery is temporarily unavailable. Please try again later.",
        });
      } else {
        setFeedback({
          tone: "error",
          text: "Could not deliver the welcome email right now. Please try again later.",
        });
      }
    } catch {
      setFeedback({
        tone: "error",
        text: "Could not deliver the welcome email right now. Please try again later.",
      });
    } finally {
      setIsSending(false);
    }
  }

  const isCapReached = status.dailyRemaining <= 0;
  const isButtonDisabled = isSending || secondsLeft > 0 || isCapReached;

  const containerClasses =
    feedback?.tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : status.status === "failed"
        ? "border-amber-200 bg-amber-50 text-amber-900"
        : "border-slate-200 bg-white text-slate-800";

  return (
    <div
      role="status"
      className={`flex flex-col gap-3 rounded-lg border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${containerClasses}`}
    >
      <div className="min-w-0 text-sm">
        <p className="font-medium">
          {feedback?.tone === "success"
            ? feedback.text
            : status.status === "failed"
              ? "Your welcome email couldn't be delivered yet."
              : "Your welcome email is still pending delivery."}
        </p>
        {feedback && feedback.tone !== "success" && (
          <p className="mt-0.5 text-xs opacity-90">{feedback.text}</p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {feedback?.tone !== "success" && (
          <button
            type="button"
            disabled={isButtonDisabled}
            onClick={handleResend}
            className={`rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`}
          >
            {isSending
              ? "Sending..."
              : secondsLeft > 0
                ? `Resend in ${secondsLeft}s`
                : isCapReached
                  ? "Daily limit reached"
                  : "Resend welcome email"}
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss welcome email banner"
          className={`rounded p-1 text-current opacity-70 hover:opacity-100 ${FOCUS_RING}`}
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
