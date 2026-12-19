import "server-only";

import type { EmailMode, WelcomeEmailErrorCode } from "./types";

export interface EmailLogPayload {
  event: string;
  userId?: string;
  mode?: EmailMode;
  errorCode?: WelcomeEmailErrorCode;
  httpStatus?: number;
}

/**
 * Emits structured JSON logs containing strictly allowlisted non-PII fields.
 */
export function logEmailEvent(
  level: "info" | "warn" | "error",
  payload: EmailLogPayload
): void {
  const entry: Record<string, string | number> = {
    timestamp: new Date().toISOString(),
    event: payload.event,
  };

  if (payload.userId !== undefined) {
    entry.userId = payload.userId;
  }
  if (payload.mode !== undefined) {
    entry.mode = payload.mode;
  }
  if (payload.errorCode !== undefined) {
    entry.errorCode = payload.errorCode;
  }
  if (payload.httpStatus !== undefined) {
    entry.httpStatus = payload.httpStatus;
  }

  const serialized = JSON.stringify(entry);
  if (level === "error") {
    console.error(serialized);
  } else if (level === "warn") {
    console.warn(serialized);
  } else {
    console.info(serialized);
  }
}
