import "dotenv/config";
import { randomUUID } from "node:crypto";
import { eq, inArray, like, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { NextRequest } from "next/server";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import * as schema from "@/db/schema";
import { GET as authGet, POST as authPost } from "@/app/api/auth/[...all]/route";
import { POST as resendPost } from "@/app/api/welcome-email/resend/route";
import { GET as statusGet } from "@/app/api/welcome-email/status/route";
import { createAuth } from "@/lib/auth/server";
import {
  getServerSession,
  requireAuthSession,
  UnauthorizedError,
} from "@/lib/auth/session";
import {
  getWelcomeEmailStatusForUser,
  resendWelcomeEmailForUser,
  toUtcDateString,
} from "@/lib/email/welcome-service";
import type { EmailSender } from "@/lib/email/types";

const { emailDailyQuota, rateLimit, user, welcomeEmailStatus } = schema;

const RUN_ID = randomUUID().slice(0, 8);
const BASE_URL = "http://localhost:3000";
const VALID_PASSWORD = "ValidPassword!12345";

const createdEmails: string[] = [];
const createdRateLimitIpPrefixes: string[] = [];
const usedQuotaDates = new Set<string>();

let pool: Pool;
let db: ReturnType<typeof drizzle<typeof schema>>;

function makeEmail(label: string): string {
  const email = `at06-${RUN_ID}-${label}-${randomUUID().slice(0, 6)}@test.applytrack.local`;
  createdEmails.push(email.toLowerCase());
  return email;
}

function makeTestIp(lastOctet: number): string {
  const ip = `198.51.100.${lastOctet}`;
  createdRateLimitIpPrefixes.push(`${ip}|`);
  return ip;
}

function extractSessionCookie(response: Response): string {
  const headerAccessor = response.headers as unknown as {
    getSetCookie?: () => string[];
  };
  const cookies =
    typeof headerAccessor.getSetCookie === "function"
      ? headerAccessor.getSetCookie()
      : [];

  const rawCookie =
    cookies.find((c) => c.includes("better-auth.session_token=")) ??
    response.headers.get("set-cookie") ??
    "";

  const match = rawCookie.match(/(better-auth\.session_token=[^;]+)/);
  if (!match) {
    throw new Error(`Expected session cookie in Set-Cookie header: ${rawCookie}`);
  }
  return match[1];
}

function buildAuthPostRequest(
  path: string,
  body: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): Request {
  return new Request(`${BASE_URL}/api/auth${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: BASE_URL,
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

beforeAll(() => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL must be set to run AT-06 integration tests.");
  }

  pool = new Pool({ connectionString: databaseUrl });
  db = drizzle(pool, { schema });
});

afterAll(async () => {
  if (!pool) return;

  try {
    if (createdEmails.length > 0) {
      await db.delete(user).where(inArray(user.email, createdEmails));
    }

    const rateLimitFilters = [
      ...createdRateLimitIpPrefixes.map((prefix) =>
        like(rateLimit.key, `${prefix}%`)
      ),
      like(rateLimit.key, "127.0.0.1|%"),
      like(rateLimit.key, "no-trusted-ip|%"),
    ];
    if (rateLimitFilters.length > 0) {
      await db.delete(rateLimit).where(or(...rateLimitFilters));
    }

    usedQuotaDates.add(toUtcDateString(new Date()));
    await db
      .delete(emailDailyQuota)
      .where(inArray(emailDailyQuota.quotaDate, Array.from(usedQuotaDates)));
  } finally {
    await pool.end();
  }
});

describe("AT-06 auth boundary & welcome email integration", () => {
  it(
    "supports signup, signout, immediate cookie replay rejection, sign-in, and uniform invalid-login errors",
    async () => {
      const testIp = makeTestIp(10);
      const email = makeEmail("flow");
      usedQuotaDates.add(toUtcDateString(new Date()));

      const signUpRes = await authPost(
        buildAuthPostRequest(
          "/sign-up/email",
          {
            name: "  Aarav Sharma  ",
            email,
            password: VALID_PASSWORD,
          },
          { "x-vercel-forwarded-for": testIp }
        )
      );
      expect(signUpRes.status).toBe(200);
      const signUpBody = (await signUpRes.json()) as {
        user: { id: string; name: string; email: string };
      };
      expect(signUpBody.user.name).toBe("Aarav Sharma");
      expect(signUpBody.user.email).toBe(email.toLowerCase());

      const sessionCookie = extractSessionCookie(signUpRes);

      // Session helpers validate cookie
      const reqHeaders = new Headers({ cookie: sessionCookie });
      const activeSession = await getServerSession(reqHeaders);
      expect(activeSession?.user.id).toBe(signUpBody.user.id);
      const requiredSession = await requireAuthSession(reqHeaders);
      expect(requiredSession.user.email).toBe(email.toLowerCase());

      // Status endpoint succeeds with valid cookie
      const statusRes = await statusGet(
        new NextRequest(`${BASE_URL}/api/welcome-email/status`, {
          headers: { cookie: sessionCookie },
        })
      );
      expect(statusRes.status).toBe(200);
      const statusDto = (await statusRes.json()) as {
        status: string;
        dailyRemaining: number;
      };
      expect(statusDto.status).toBe("sent");
      expect(statusDto.dailyRemaining).toBe(2);

      // Sign out revokes session
      const signOutRes = await authPost(
        buildAuthPostRequest(
          "/sign-out",
          {},
          {
            cookie: sessionCookie,
            "x-vercel-forwarded-for": testIp,
          }
        )
      );
      expect(signOutRes.status).toBe(200);

      // Immediate post-logout cookie replay must be rejected
      expect(await getServerSession(new Headers({ cookie: sessionCookie }))).toBeNull();
      await expect(
        requireAuthSession(new Headers({ cookie: sessionCookie }))
      ).rejects.toBeInstanceOf(UnauthorizedError);

      const replayedStatus = await statusGet(
        new NextRequest(`${BASE_URL}/api/welcome-email/status`, {
          headers: { cookie: sessionCookie },
        })
      );
      expect(replayedStatus.status).toBe(401);

      const replayedResend = await resendPost(
        new NextRequest(`${BASE_URL}/api/welcome-email/resend`, {
          method: "POST",
          headers: { cookie: sessionCookie },
        })
      );
      expect(replayedResend.status).toBe(401);

      // Uniform sign-in errors: wrong password vs nonexistent email
      const wrongPasswordRes = await authPost(
        buildAuthPostRequest(
          "/sign-in/email",
          { email, password: "WrongPassword!123" },
          { "x-vercel-forwarded-for": testIp }
        )
      );
      const nonexistentRes = await authPost(
        buildAuthPostRequest(
          "/sign-in/email",
          { email: makeEmail("missing"), password: "WrongPassword!123" },
          { "x-vercel-forwarded-for": testIp }
        )
      );

      expect(wrongPasswordRes.status).toBe(401);
      expect(nonexistentRes.status).toBe(401);
      const wrongBody = (await wrongPasswordRes.json()) as {
        code?: string;
        message?: string;
      };
      const missingBody = (await nonexistentRes.json()) as {
        code?: string;
        message?: string;
      };
      expect(wrongBody.message).toBe("Invalid email or password");
      expect(missingBody.message).toBe("Invalid email or password");
      expect(wrongBody.code).toBe(missingBody.code);

      // Valid sign-in succeeds and GET /api/auth/get-session works
      const signInRes = await authPost(
        buildAuthPostRequest(
          "/sign-in/email",
          { email, password: VALID_PASSWORD },
          { "x-vercel-forwarded-for": testIp }
        )
      );
      expect(signInRes.status).toBe(200);
      const newCookie = extractSessionCookie(signInRes);
      const getSessionRes = await authGet(
        new Request(`${BASE_URL}/api/auth/get-session`, {
          headers: { cookie: newCookie },
        })
      );
      expect(getSessionRes.status).toBe(200);
    },
    30_000
  );

  it(
    "rejects weak/oversized passwords and unsafe signup display names before DB write",
    async () => {
      const testIp = makeTestIp(11);
      const badPassEmail = makeEmail("badpass");
      const badPassRes = await authPost(
        buildAuthPostRequest(
          "/sign-up/email",
          {
            name: "Valid Name",
            email: badPassEmail,
            password: "short9chr",
          },
          { "x-vercel-forwarded-for": testIp }
        )
      );
      expect(badPassRes.status).toBe(400);

      const longPassRes = await authPost(
        buildAuthPostRequest(
          "/sign-up/email",
          {
            name: "Valid Name",
            email: makeEmail("longpass"),
            password: "a".repeat(129),
          },
          { "x-vercel-forwarded-for": testIp }
        )
      );
      expect(longPassRes.status).toBe(400);

      const badNameEmail = makeEmail("badname");
      const badNameRes = await authPost(
        buildAuthPostRequest(
          "/sign-up/email",
          {
            name: "Alex\r\nBcc:victim@example.com",
            email: badNameEmail,
            password: VALID_PASSWORD,
          },
          { "x-vercel-forwarded-for": testIp }
        )
      );
      expect(badNameRes.status).toBe(400);

      const bidiNameRes = await authPost(
        buildAuthPostRequest(
          "/sign-up/email",
          {
            name: "Alex\u202ESharma",
            email: makeEmail("bidiname"),
            password: VALID_PASSWORD,
          },
          { "x-vercel-forwarded-for": testIp }
        )
      );
      expect(bidiNameRes.status).toBe(400);

      const createdBadUsers = await db
        .select()
        .from(user)
        .where(inArray(user.email, [badPassEmail, badNameEmail]));
      expect(createdBadUsers).toHaveLength(0);
    },
    30_000
  );

  it(
    "enforces Postgres-backed rate limits for sign-in (10/15m) and sign-up (5/1h) and resists spoofed X-Forwarded-For",
    async () => {
      const signInIp = makeTestIp(20);
      const missingUserEmail = makeEmail("rl-signin");

      for (let i = 1; i <= 10; i++) {
        const res = await authPost(
          buildAuthPostRequest(
            "/sign-in/email",
            { email: missingUserEmail, password: "WrongPassword!123" },
            {
              "x-vercel-forwarded-for": signInIp,
              "x-forwarded-for": `203.0.113.${i}`,
            }
          )
        );
        expect(res.status).toBe(401);
      }

      const rateLimitedSignIn = await authPost(
        buildAuthPostRequest(
          "/sign-in/email",
          { email: missingUserEmail, password: "WrongPassword!123" },
          {
            "x-vercel-forwarded-for": signInIp,
            "x-forwarded-for": "203.0.113.250",
          }
        )
      );
      expect(rateLimitedSignIn.status).toBe(429);

      const rlRows = await db
        .select()
        .from(rateLimit)
        .where(eq(rateLimit.key, `${signInIp}|/sign-in/email`));
      expect(rlRows).toHaveLength(1);
      expect(rlRows[0]?.count).toBe(10);

      // Sign-up limit: 5 requests / 1h
      const signUpIp = makeTestIp(21);
      for (let i = 1; i <= 5; i++) {
        const res = await authPost(
          buildAuthPostRequest(
            "/sign-up/email",
            {
              name: "Invalid\nName",
              email: makeEmail(`rl-su-${i}`),
              password: VALID_PASSWORD,
            },
            {
              "x-vercel-forwarded-for": signUpIp,
              "x-forwarded-for": `203.0.113.${100 + i}`,
            }
          )
        );
        expect(res.status).toBe(400);
      }

      const rateLimitedSignUp = await authPost(
        buildAuthPostRequest(
          "/sign-up/email",
          {
            name: "Valid Name",
            email: makeEmail("rl-su-6"),
            password: VALID_PASSWORD,
          },
          {
            "x-vercel-forwarded-for": signUpIp,
            "x-forwarded-for": "203.0.113.199",
          }
        )
      );
      expect(rateLimitedSignUp.status).toBe(429);

      // Production mode without x-vercel-forwarded-for ignores spoofed X-Forwarded-For
      const prevNodeEnv = process.env.NODE_ENV;
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      try {
        vi.stubEnv("NODE_ENV", "production");
        const prodAuth = createAuth({
          db,
          enableNextCookies: false,
          env: {
            ...process.env,
            NODE_ENV: "production",
            BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
            BETTER_AUTH_URL: "http://localhost:3000",
            EMAIL_MODE: "noop",
          } as NodeJS.ProcessEnv,
        });

        for (let i = 1; i <= 10; i++) {
          const res = await prodAuth.handler(
            buildAuthPostRequest(
              "/sign-in/email",
              { email: missingUserEmail, password: "WrongPassword!123" },
              { "x-forwarded-for": `192.0.2.${i}` }
            )
          );
          expect(res.status).toBe(401);
        }

        const blockedInProd = await prodAuth.handler(
          buildAuthPostRequest(
            "/sign-in/email",
            { email: missingUserEmail, password: "WrongPassword!123" },
            { "x-forwarded-for": "192.0.2.254" }
          )
        );
        expect(blockedInProd.status).toBe(429);
      } finally {
        vi.unstubAllEnvs();
        if (prevNodeEnv !== undefined) {
          vi.stubEnv("NODE_ENV", prevNodeEnv);
        }
        warnSpy.mockRestore();
      }
    },
    30_000
  );

  it(
    "completes signup non-blockingly when welcome email fails, times out, or hits global daily cap",
    async () => {
      const testIp = makeTestIp(30);
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      try {
        // 1. Provider 5XX
        usedQuotaDates.add(toUtcDateString(new Date()));
        const fail5xxSender: EmailSender = {
          sendWelcomeEmail: async () => ({
            ok: false,
            errorCode: "PROVIDER_5XX",
            httpStatus: 503,
          }),
        };
        const auth5xx = createAuth({
          db,
          emailSender: fail5xxSender,
          enableNextCookies: false,
        });

        const email1 = makeEmail("fail5xx");
        const res1 = await auth5xx.handler(
          buildAuthPostRequest(
            "/sign-up/email",
            { name: "Priya", email: email1, password: VALID_PASSWORD },
            { "x-vercel-forwarded-for": testIp }
          )
        );
        expect(res1.status).toBe(200);
        const body1 = (await res1.json()) as { user: { id: string } };
        const [row1] = await db
          .select()
          .from(welcomeEmailStatus)
          .where(eq(welcomeEmailStatus.userId, body1.user.id));
        expect(row1?.status).toBe("failed");
        expect(row1?.lastErrorCode).toBe("PROVIDER_5XX");

        // 2. Provider timeout
        const timeoutSender: EmailSender = {
          sendWelcomeEmail: async () => ({
            ok: false,
            errorCode: "PROVIDER_TIMEOUT",
          }),
        };
        const authTimeout = createAuth({
          db,
          emailSender: timeoutSender,
          enableNextCookies: false,
        });

        const email2 = makeEmail("timeout");
        const res2 = await authTimeout.handler(
          buildAuthPostRequest(
            "/sign-up/email",
            { name: "Priya", email: email2, password: VALID_PASSWORD },
            { "x-vercel-forwarded-for": testIp }
          )
        );
        expect(res2.status).toBe(200);
        const body2 = (await res2.json()) as { user: { id: string } };
        const [row2] = await db
          .select()
          .from(welcomeEmailStatus)
          .where(eq(welcomeEmailStatus.userId, body2.user.id));
        expect(row2?.status).toBe("failed");
        expect(row2?.lastErrorCode).toBe("PROVIDER_TIMEOUT");

        // 3. Global 200/day cap on fixed date 1999-02-01 (zero provider calls)
        const capDate = "1999-02-01";
        usedQuotaDates.add(capDate);
        await db
          .insert(emailDailyQuota)
          .values({ quotaDate: capDate, sendCount: 200 })
          .onConflictDoUpdate({
            target: emailDailyQuota.quotaDate,
            set: { sendCount: 200 },
          });

        const spySender: EmailSender = {
          sendWelcomeEmail: vi.fn(async () => ({ ok: true as const })),
        };
        const authCap = createAuth({
          db,
          emailSender: spySender,
          enableNextCookies: false,
          now: () => new Date("1999-02-01T12:00:00.000Z"),
        });

        const email3 = makeEmail("globalcap");
        const res3 = await authCap.handler(
          buildAuthPostRequest(
            "/sign-up/email",
            { name: "Priya", email: email3, password: VALID_PASSWORD },
            { "x-vercel-forwarded-for": testIp }
          )
        );
        expect(res3.status).toBe(200);
        expect(spySender.sendWelcomeEmail).not.toHaveBeenCalled();

        const body3 = (await res3.json()) as { user: { id: string } };
        const [row3] = await db
          .select()
          .from(welcomeEmailStatus)
          .where(eq(welcomeEmailStatus.userId, body3.user.id));
        expect(row3?.status).toBe("failed");
        expect(row3?.lastErrorCode).toBe("GLOBAL_CAP_REACHED");
        expect(row3?.dailyAttemptCount).toBe(0);
      } finally {
        errSpy.mockRestore();
        warnSpy.mockRestore();
      }
    },
    30_000
  );

  it(
    "enforces auth, body-override immunity, 60s cooldown, 3/day user cap, and 200/day global cap rollback on resend",
    async () => {
      // Unauthenticated requests return 401
      expect(
        (await statusGet(new NextRequest(`${BASE_URL}/api/welcome-email/status`))).status
      ).toBe(401);
      expect(
        (
          await resendPost(
            new NextRequest(`${BASE_URL}/api/welcome-email/resend`, {
              method: "POST",
            })
          )
        ).status
      ).toBe(401);

      const testIp = makeTestIp(40);
      const userEmail = makeEmail("resend");
      usedQuotaDates.add(toUtcDateString(new Date()));

      const signUpRes = await authPost(
        buildAuthPostRequest(
          "/sign-up/email",
          { name: "Meera Nair", email: userEmail, password: VALID_PASSWORD },
          { "x-vercel-forwarded-for": testIp }
        )
      );
      expect(signUpRes.status).toBe(200);
      const signUpBody = (await signUpRes.json()) as {
        user: { id: string };
      };
      const sessionCookie = extractSessionCookie(signUpRes);

      // Immediate resend via HTTP route hits 60s cooldown (ignoring attacker body)
      const cooldownRes = await resendPost(
        new NextRequest(`${BASE_URL}/api/welcome-email/resend`, {
          method: "POST",
          headers: {
            cookie: sessionCookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            email: "attacker@evil.example",
            name: "Attacker",
          }),
        })
      );
      expect(cooldownRes.status).toBe(429);
      const cooldownBody = (await cooldownRes.json()) as {
        code: string;
        retryAfterSeconds: number;
      };
      expect(cooldownBody.code).toBe("COOLDOWN_ACTIVE");
      expect(cooldownBody.retryAfterSeconds).toBeGreaterThan(0);
      expect(cooldownRes.headers.get("retry-after")).toBe(
        String(cooldownBody.retryAfterSeconds)
      );

      // Test 3/day cap & global cap rollback with deterministic UTC clock on 1999-03-01
      const fixedDay = "1999-03-01";
      usedQuotaDates.add(fixedDay);
      const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      try {
        // Reset user's welcome_email_status row to a fresh UTC day (1999-03-01, count 0, old lastAttemptAt)
        const baseTime = new Date("1999-03-01T10:00:00.000Z");
        await db
          .update(welcomeEmailStatus)
          .set({
            dailyAttemptDate: fixedDay,
            dailyAttemptCount: 0,
            lastAttemptAt: new Date("1999-02-28T10:00:00.000Z"),
            updatedAt: baseTime,
          })
          .where(eq(welcomeEmailStatus.userId, signUpBody.user.id));

        const spySender: EmailSender = {
          sendWelcomeEmail: vi.fn(async () => ({ ok: true as const })),
        };

        // Attempt 1 (succeeds)
        const r1 = await resendWelcomeEmailForUser(
          { userId: signUpBody.user.id, email: userEmail, name: "Meera Nair" },
          {
            db,
            emailSender: spySender,
            now: () => new Date("1999-03-01T10:00:00.000Z"),
          }
        );
        expect(r1.ok).toBe(true);
        expect(r1.status.dailyRemaining).toBe(2);

        // Attempt 2 (+61s, succeeds)
        const r2 = await resendWelcomeEmailForUser(
          { userId: signUpBody.user.id, email: userEmail, name: "Meera Nair" },
          {
            db,
            emailSender: spySender,
            now: () => new Date("1999-03-01T10:01:01.000Z"),
          }
        );
        expect(r2.ok).toBe(true);
        expect(r2.status.dailyRemaining).toBe(1);

        // Verify global cap rollback: set 1999-03-01 quota to 200 before attempt 3
        await db
          .update(emailDailyQuota)
          .set({ sendCount: 200 })
          .where(eq(emailDailyQuota.quotaDate, fixedDay));

        const r3Cap = await resendWelcomeEmailForUser(
          { userId: signUpBody.user.id, email: userEmail, name: "Meera Nair" },
          {
            db,
            emailSender: spySender,
            now: () => new Date("1999-03-01T10:02:02.000Z"),
          }
        );
        expect(r3Cap.ok).toBe(false);
        if (!r3Cap.ok) {
          expect(r3Cap.outcome).toBe("GLOBAL_CAP_REACHED");
        }
        expect(spySender.sendWelcomeEmail).toHaveBeenCalledTimes(2);

        // Confirm Tx 1 rolled back: dailyRemaining must still be 1 and status still "sent"
        const statusAfterRollback = await getWelcomeEmailStatusForUser(
          signUpBody.user.id,
          {
            db,
            now: () => new Date("1999-03-01T10:02:02.000Z"),
          }
        );
        expect(statusAfterRollback.dailyRemaining).toBe(1);
        expect(statusAfterRollback.status).toBe("sent");

        // Restore quota below 200, complete attempt 3, then attempt 4 hits USER_DAILY_CAP_REACHED
        await db
          .update(emailDailyQuota)
          .set({ sendCount: 2 })
          .where(eq(emailDailyQuota.quotaDate, fixedDay));

        const r3 = await resendWelcomeEmailForUser(
          { userId: signUpBody.user.id, email: userEmail, name: "Meera Nair" },
          {
            db,
            emailSender: spySender,
            now: () => new Date("1999-03-01T10:03:03.000Z"),
          }
        );
        expect(r3.ok).toBe(true);
        expect(r3.status.dailyRemaining).toBe(0);

        const r4 = await resendWelcomeEmailForUser(
          { userId: signUpBody.user.id, email: userEmail, name: "Meera Nair" },
          {
            db,
            emailSender: spySender,
            now: () => new Date("1999-03-01T10:05:00.000Z"),
          }
        );
        expect(r4.ok).toBe(false);
        if (!r4.ok) {
          expect(r4.outcome).toBe("USER_DAILY_CAP_REACHED");
        }
        expect(spySender.sendWelcomeEmail).toHaveBeenCalledTimes(3);
      } finally {
        infoSpy.mockRestore();
        warnSpy.mockRestore();
      }
    },
    30_000
  );
});
