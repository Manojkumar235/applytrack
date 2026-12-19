import "server-only";

import { and, eq, isNull, lt, lte, or, sql } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { emailDailyQuota, welcomeEmailStatus } from "@/db/schema";
import { logEmailEvent } from "./logger";
import { createEmailSender } from "./sender";
import type {
  EmailSender,
  WelcomeEmailDeliveryStatus,
  WelcomeEmailErrorCode,
  WelcomeEmailStatusDto,
} from "./types";

export const WELCOME_EMAIL_COOLDOWN_SECONDS = 60;
export const WELCOME_EMAIL_USER_DAILY_LIMIT = 3;
export const WELCOME_EMAIL_GLOBAL_DAILY_LIMIT = 200;

const ERROR_CODE_REGEX = /^[A-Z0-9_]{1,64}$/;

const VALID_ERROR_CODES = new Set<WelcomeEmailErrorCode>([
  "GLOBAL_CAP_REACHED",
  "PROVIDER_TIMEOUT",
  "PROVIDER_5XX",
  "PROVIDER_4XX",
  "PROVIDER_QUOTA",
  "PROVIDER_NETWORK_ERROR",
  "EMAIL_CONFIG_ERROR",
  "UNKNOWN_EMAIL_ERROR",
]);

class GlobalCapReachedAbort extends Error {
  constructor() {
    super("Global daily email quota reached.");
  }
}

export interface WelcomeEmailStatusRow {
  userId: string;
  status: WelcomeEmailDeliveryStatus;
  lastAttemptAt: Date | null;
  sentAt: Date | null;
  dailyAttemptDate: string;
  dailyAttemptCount: number;
  lastErrorCode: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toUtcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function sanitizeErrorCode(code: string): WelcomeEmailErrorCode {
  if (
    ERROR_CODE_REGEX.test(code) &&
    VALID_ERROR_CODES.has(code as WelcomeEmailErrorCode)
  ) {
    return code as WelcomeEmailErrorCode;
  }
  return "UNKNOWN_EMAIL_ERROR";
}

export function buildWelcomeEmailStatusDto(
  row: WelcomeEmailStatusRow | null | undefined,
  now: Date
): WelcomeEmailStatusDto {
  if (!row) {
    return {
      status: "pending",
      lastAttemptAt: null,
      sentAt: null,
      canResend: true,
      retryAfterSeconds: 0,
      dailyRemaining: WELCOME_EMAIL_USER_DAILY_LIMIT,
    };
  }

  const todayUtc = toUtcDateString(now);
  const usedToday =
    row.dailyAttemptDate === todayUtc ? row.dailyAttemptCount : 0;
  const dailyRemaining = Math.max(0, WELCOME_EMAIL_USER_DAILY_LIMIT - usedToday);

  let retryAfterSeconds = 0;
  if (row.lastAttemptAt) {
    const elapsedMs = now.getTime() - row.lastAttemptAt.getTime();
    const remainingMs = WELCOME_EMAIL_COOLDOWN_SECONDS * 1000 - elapsedMs;
    if (remainingMs > 0) {
      retryAfterSeconds = Math.min(
        WELCOME_EMAIL_COOLDOWN_SECONDS,
        Math.ceil(remainingMs / 1000)
      );
    }
  }

  return {
    status: row.status,
    lastAttemptAt: row.lastAttemptAt ? row.lastAttemptAt.toISOString() : null,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    canResend: dailyRemaining > 0 && retryAfterSeconds === 0,
    retryAfterSeconds,
    dailyRemaining,
  };
}

async function reserveGlobalQuotaSlot(
  tx: Parameters<Parameters<Database["transaction"]>[0]>[0],
  utcDate: string,
  now: Date
): Promise<boolean> {
  const reserved = await tx
    .insert(emailDailyQuota)
    .values({
      quotaDate: utcDate,
      sendCount: 1,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: emailDailyQuota.quotaDate,
      set: {
        sendCount: sql`${emailDailyQuota.sendCount} + 1`,
        updatedAt: now,
      },
      setWhere: lt(emailDailyQuota.sendCount, WELCOME_EMAIL_GLOBAL_DAILY_LIMIT),
    })
    .returning({ sendCount: emailDailyQuota.sendCount });

  return reserved.length > 0;
}

export async function getWelcomeEmailStatusForUser(
  userId: string,
  deps?: { db?: Database; now?: () => Date }
): Promise<WelcomeEmailStatusDto> {
  const db = deps?.db ?? getDb();
  const now = (deps?.now ?? (() => new Date()))();

  const [row] = await db
    .select()
    .from(welcomeEmailStatus)
    .where(eq(welcomeEmailStatus.userId, userId))
    .limit(1);

  return buildWelcomeEmailStatusDto(row, now);
}

export async function sendInitialWelcomeEmail(
  params: { userId: string; email: string; name: string },
  deps?: { db?: Database; emailSender?: EmailSender; now?: () => Date }
): Promise<{
  status: "sent" | "failed";
  errorCode: WelcomeEmailErrorCode | null;
}> {
  const db = deps?.db ?? getDb();
  const emailSender = deps?.emailSender ?? createEmailSender();
  const nowFn = deps?.now ?? (() => new Date());
  const now = nowFn();
  const utcDate = toUtcDateString(now);

  const slotReserved = await db.transaction(async (tx) => {
    const reserved = await reserveGlobalQuotaSlot(tx, utcDate, now);

    if (reserved) {
      await tx.insert(welcomeEmailStatus).values({
        userId: params.userId,
        status: "pending",
        lastAttemptAt: now,
        sentAt: null,
        dailyAttemptDate: utcDate,
        dailyAttemptCount: 1,
        lastErrorCode: null,
        createdAt: now,
        updatedAt: now,
      });
      return true;
    }

    await tx.insert(welcomeEmailStatus).values({
      userId: params.userId,
      status: "failed",
      lastAttemptAt: now,
      sentAt: null,
      dailyAttemptDate: utcDate,
      dailyAttemptCount: 0,
      lastErrorCode: "GLOBAL_CAP_REACHED",
      createdAt: now,
      updatedAt: now,
    });
    return false;
  });

  if (!slotReserved) {
    logEmailEvent("warn", {
      event: "welcome_email.global_cap_reached",
      userId: params.userId,
      errorCode: "GLOBAL_CAP_REACHED",
    });
    return { status: "failed", errorCode: "GLOBAL_CAP_REACHED" };
  }

  let sendResult: Awaited<ReturnType<EmailSender["sendWelcomeEmail"]>>;
  try {
    sendResult = await emailSender.sendWelcomeEmail({
      userId: params.userId,
      toEmail: params.email,
      userName: params.name,
    });
  } catch {
    sendResult = { ok: false, errorCode: "UNKNOWN_EMAIL_ERROR" };
  }

  const completedAt = nowFn();

  if (sendResult.ok) {
    await db
      .update(welcomeEmailStatus)
      .set({
        status: "sent",
        sentAt: completedAt,
        lastErrorCode: null,
        updatedAt: completedAt,
      })
      .where(eq(welcomeEmailStatus.userId, params.userId));

    return { status: "sent", errorCode: null };
  }

  const safeErrorCode = sanitizeErrorCode(sendResult.errorCode);
  await db
    .update(welcomeEmailStatus)
    .set({
      status: "failed",
      lastErrorCode: safeErrorCode,
      updatedAt: completedAt,
    })
    .where(eq(welcomeEmailStatus.userId, params.userId));

  return { status: "failed", errorCode: safeErrorCode };
}

export type ResendWelcomeEmailResult =
  | { ok: true; outcome: "SENT"; status: WelcomeEmailStatusDto }
  | {
      ok: false;
      outcome: "COOLDOWN_ACTIVE" | "USER_DAILY_CAP_REACHED" | "GLOBAL_CAP_REACHED";
      retryAfterSeconds: number;
      status: WelcomeEmailStatusDto;
    }
  | {
      ok: false;
      outcome: "DELIVERY_FAILED";
      errorCode: WelcomeEmailErrorCode;
      status: WelcomeEmailStatusDto;
    };

export async function resendWelcomeEmailForUser(
  params: { userId: string; email: string; name: string },
  deps?: { db?: Database; emailSender?: EmailSender; now?: () => Date }
): Promise<ResendWelcomeEmailResult> {
  const db = deps?.db ?? getDb();
  const emailSender = deps?.emailSender ?? createEmailSender();
  const nowFn = deps?.now ?? (() => new Date());
  const now = nowFn();
  const utcDate = toUtcDateString(now);
  const cooldownCutoff = new Date(
    now.getTime() - WELCOME_EMAIL_COOLDOWN_SECONDS * 1000
  );

  let claimOutcome: "CLAIMED" | "DENIED_USER_LIMIT" | "GLOBAL_CAP_REACHED";

  try {
    claimOutcome = await db.transaction(async (tx) => {
      await tx
        .insert(welcomeEmailStatus)
        .values({
          userId: params.userId,
          status: "pending",
          dailyAttemptDate: utcDate,
          dailyAttemptCount: 0,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({ target: welcomeEmailStatus.userId });

      const updatedRows = await tx
        .update(welcomeEmailStatus)
        .set({
          status: "pending",
          lastAttemptAt: now,
          dailyAttemptDate: utcDate,
          dailyAttemptCount: sql<number>`CASE WHEN ${welcomeEmailStatus.dailyAttemptDate} < ${utcDate}::date THEN 1 ELSE ${welcomeEmailStatus.dailyAttemptCount} + 1 END`,
          lastErrorCode: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(welcomeEmailStatus.userId, params.userId),
            or(
              isNull(welcomeEmailStatus.lastAttemptAt),
              lte(welcomeEmailStatus.lastAttemptAt, cooldownCutoff)
            ),
            or(
              lt(welcomeEmailStatus.dailyAttemptDate, utcDate),
              lt(
                welcomeEmailStatus.dailyAttemptCount,
                WELCOME_EMAIL_USER_DAILY_LIMIT
              )
            )
          )
        )
        .returning();

      if (updatedRows.length === 0) {
        return "DENIED_USER_LIMIT";
      }

      const globalReserved = await reserveGlobalQuotaSlot(tx, utcDate, now);
      if (!globalReserved) {
        throw new GlobalCapReachedAbort();
      }

      return "CLAIMED";
    });
  } catch (error) {
    if (error instanceof GlobalCapReachedAbort) {
      claimOutcome = "GLOBAL_CAP_REACHED";
    } else {
      throw error;
    }
  }

  if (claimOutcome === "DENIED_USER_LIMIT") {
    const status = await getWelcomeEmailStatusForUser(params.userId, {
      db,
      now: () => now,
    });
    const outcome =
      status.dailyRemaining === 0
        ? "USER_DAILY_CAP_REACHED"
        : "COOLDOWN_ACTIVE";
    return {
      ok: false,
      outcome,
      retryAfterSeconds: status.retryAfterSeconds,
      status,
    };
  }

  if (claimOutcome === "GLOBAL_CAP_REACHED") {
    logEmailEvent("warn", {
      event: "welcome_email.resend_global_cap_reached",
      userId: params.userId,
      errorCode: "GLOBAL_CAP_REACHED",
    });
    const status = await getWelcomeEmailStatusForUser(params.userId, {
      db,
      now: () => now,
    });
    return {
      ok: false,
      outcome: "GLOBAL_CAP_REACHED",
      retryAfterSeconds: 0,
      status,
    };
  }

  let sendResult: Awaited<ReturnType<EmailSender["sendWelcomeEmail"]>>;
  try {
    sendResult = await emailSender.sendWelcomeEmail({
      userId: params.userId,
      toEmail: params.email,
      userName: params.name,
    });
  } catch {
    sendResult = { ok: false, errorCode: "UNKNOWN_EMAIL_ERROR" };
  }

  const completedAt = nowFn();

  if (sendResult.ok) {
    const [updated] = await db
      .update(welcomeEmailStatus)
      .set({
        status: "sent",
        sentAt: completedAt,
        lastErrorCode: null,
        updatedAt: completedAt,
      })
      .where(eq(welcomeEmailStatus.userId, params.userId))
      .returning();

    return {
      ok: true,
      outcome: "SENT",
      status: buildWelcomeEmailStatusDto(updated, completedAt),
    };
  }

  const safeErrorCode = sanitizeErrorCode(sendResult.errorCode);
  const [updated] = await db
    .update(welcomeEmailStatus)
    .set({
      status: "failed",
      lastErrorCode: safeErrorCode,
      updatedAt: completedAt,
    })
    .where(eq(welcomeEmailStatus.userId, params.userId))
    .returning();

  return {
    ok: false,
    outcome: "DELIVERY_FAILED",
    errorCode: safeErrorCode,
    status: buildWelcomeEmailStatusDto(updated, completedAt),
  };
}
