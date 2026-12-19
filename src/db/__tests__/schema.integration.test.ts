import "dotenv/config";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";

const {
  account,
  emailDailyQuota,
  jobApplications,
  rateLimit,
  session,
  user,
  welcomeEmailStatus,
} = schema;

const TEST_RUN_ID = randomUUID().slice(0, 8);
const TEST_QUOTA_DATES = ["1999-01-01", "1999-01-02"];

const createdUserIds: string[] = [];
const createdRateLimitIds: string[] = [];

let pool: Pool;
let db: ReturnType<typeof drizzle<typeof schema>>;

function makeUserId(label: string): string {
  const id = `test-user-${TEST_RUN_ID}-${label}-${randomUUID().slice(0, 6)}`;
  createdUserIds.push(id);
  return id;
}

function makeRateLimitId(label: string): string {
  const id = `test-rl-${TEST_RUN_ID}-${label}-${randomUUID().slice(0, 6)}`;
  createdRateLimitIds.push(id);
  return id;
}

async function expectPgErrorCode(
  operation: Promise<unknown>,
  expectedCode: string
): Promise<void> {
  let caught: unknown;
  try {
    await operation;
  } catch (error) {
    caught = error;
  }

  expect(caught).toBeDefined();
  const pgErr = caught as {
    code?: string;
    cause?: { code?: string };
  };
  const actualCode = pgErr.code ?? pgErr.cause?.code;
  expect(actualCode).toBe(expectedCode);
}

beforeAll(() => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL must be set to run DB integration tests.");
  }

  pool = new Pool({ connectionString: databaseUrl });
  db = drizzle(pool, { schema });
});

afterAll(async () => {
  if (!pool) return;

  try {
    if (createdUserIds.length > 0) {
      await db.delete(user).where(inArray(user.id, createdUserIds));
    }
    if (createdRateLimitIds.length > 0) {
      await db
        .delete(rateLimit)
        .where(inArray(rateLimit.id, createdRateLimitIds));
    }
    await db
      .delete(emailDailyQuota)
      .where(inArray(emailDailyQuota.quotaDate, TEST_QUOTA_DATES));
  } finally {
    await pool.end();
  }
});

describe("AT-05 schema & migration integrity", () => {
  it("records exactly 1 applied Drizzle migration in drizzle.__drizzle_migrations", async () => {
    const tableCheck = await pool.query<{ tbl: string | null }>(
      "SELECT to_regclass('drizzle.__drizzle_migrations') AS tbl;"
    );
    expect(tableCheck.rows[0]?.tbl).toBe("drizzle.__drizzle_migrations");

    const countResult = await pool.query<{ row_count: number }>(
      "SELECT count(*)::int AS row_count FROM drizzle.__drizzle_migrations;"
    );
    expect(countResult.rows[0]?.row_count).toBe(1);
  });

  it("contains all 8 tables, 2 enums, and 10 non-PK indexes in public schema", async () => {
    const tablesResult = await pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name;`
    );
    expect(tablesResult.rows.map((r) => r.table_name)).toEqual([
      "account",
      "email_daily_quota",
      "job_applications",
      "rate_limit",
      "session",
      "user",
      "verification",
      "welcome_email_status",
    ]);

    const enumsResult = await pool.query<{ typname: string }>(
      `SELECT t.typname
       FROM pg_type t
       JOIN pg_namespace n ON n.oid = t.typnamespace
       WHERE n.nspname = 'public' AND t.typtype = 'e'
       ORDER BY t.typname;`
    );
    expect(enumsResult.rows.map((r) => r.typname)).toEqual([
      "application_stage",
      "welcome_email_delivery_status",
    ]);

    const nonPkIndexesResult = await pool.query<{ index_name: string }>(
      `SELECT i.relname AS index_name
       FROM pg_index ix
       JOIN pg_class i ON i.oid = ix.indexrelid
       JOIN pg_class t ON t.oid = ix.indrelid
       JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE n.nspname = 'public' AND NOT ix.indisprimary
       ORDER BY i.relname;`
    );
    expect(nonPkIndexesResult.rows.map((r) => r.index_name)).toEqual([
      "account_user_id_idx",
      "job_applications_active_list_idx",
      "job_applications_archived_list_idx",
      "job_applications_follow_up_idx",
      "job_applications_user_id_id_idx",
      "rate_limit_key_unique",
      "session_token_unique",
      "session_user_id_idx",
      "user_email_unique",
      "verification_identifier_idx",
    ]);
  });

  it("enforces UNIQUE constraints on user.email, session.token, and rate_limit.key", async () => {
    const userId1 = makeUserId("uniq1");
    const userId2 = makeUserId("uniq2");
    const duplicateEmail = `uniq-${TEST_RUN_ID}@example.com`;

    await db.insert(user).values({
      id: userId1,
      name: "Unique One",
      email: duplicateEmail,
    });

    await expectPgErrorCode(
      db.insert(user).values({
        id: userId2,
        name: "Unique Two",
        email: duplicateEmail,
      }),
      "23505"
    );

    const dupToken = `tok-${TEST_RUN_ID}-${randomUUID()}`;
    await db.insert(session).values({
      id: `sess-1-${TEST_RUN_ID}`,
      expiresAt: new Date(Date.now() + 60_000),
      token: dupToken,
      userId: userId1,
    });

    await expectPgErrorCode(
      db.insert(session).values({
        id: `sess-2-${TEST_RUN_ID}`,
        expiresAt: new Date(Date.now() + 60_000),
        token: dupToken,
        userId: userId1,
      }),
      "23505"
    );

    const rlId1 = makeRateLimitId("1");
    const rlId2 = makeRateLimitId("2");
    const dupKey = `rl-key-${TEST_RUN_ID}`;
    const nowMs = Date.now();

    await db.insert(rateLimit).values({
      id: rlId1,
      key: dupKey,
      count: 1,
      lastRequest: nowMs,
    });

    await expectPgErrorCode(
      db.insert(rateLimit).values({
        id: rlId2,
        key: dupKey,
        count: 2,
        lastRequest: nowMs,
      }),
      "23505"
    );
  });

  it("stores 64-bit epoch milliseconds in rate_limit.last_request", async () => {
    const rlId = makeRateLimitId("bigint");
    const epochMs = Date.now();
    expect(epochMs).toBeGreaterThan(2_147_483_647);

    await db.insert(rateLimit).values({
      id: rlId,
      key: `rl-bigint-${TEST_RUN_ID}`,
      count: 1,
      lastRequest: epochMs,
    });

    const [row] = await db
      .select()
      .from(rateLimit)
      .where(eq(rateLimit.id, rlId));

    expect(row?.lastRequest).toBe(epochMs);
  });

  it("cascades user deletion to session, account, job_applications, and welcome_email_status without affecting email_daily_quota", async () => {
    const cascadeUserId = makeUserId("cascade");
    await db.insert(user).values({
      id: cascadeUserId,
      name: "Cascade User",
      email: `cascade-${TEST_RUN_ID}@example.com`,
    });

    await db.insert(session).values({
      id: `sess-cas-${TEST_RUN_ID}`,
      expiresAt: new Date(Date.now() + 60_000),
      token: `tok-cas-${TEST_RUN_ID}-${randomUUID()}`,
      userId: cascadeUserId,
    });

    await db.insert(account).values({
      id: `acct-cas-${TEST_RUN_ID}`,
      accountId: cascadeUserId,
      providerId: "credential",
      userId: cascadeUserId,
    });

    await db.insert(jobApplications).values({
      userId: cascadeUserId,
      company: "Acme Corp",
      role: "Backend Engineer",
      appliedDate: "2026-01-15",
    });

    await db.insert(welcomeEmailStatus).values({
      userId: cascadeUserId,
      status: "pending",
    });

    await db
      .insert(emailDailyQuota)
      .values({ quotaDate: "1999-01-01", sendCount: 1 })
      .onConflictDoNothing();

    await db.delete(user).where(eq(user.id, cascadeUserId));

    const remainingSessions = await db
      .select()
      .from(session)
      .where(eq(session.userId, cascadeUserId));
    const remainingAccounts = await db
      .select()
      .from(account)
      .where(eq(account.userId, cascadeUserId));
    const remainingApps = await db
      .select()
      .from(jobApplications)
      .where(eq(jobApplications.userId, cascadeUserId));
    const remainingWelcome = await db
      .select()
      .from(welcomeEmailStatus)
      .where(eq(welcomeEmailStatus.userId, cascadeUserId));
    const remainingQuota = await db
      .select()
      .from(emailDailyQuota)
      .where(eq(emailDailyQuota.quotaDate, "1999-01-01"));

    expect(remainingSessions).toHaveLength(0);
    expect(remainingAccounts).toHaveLength(0);
    expect(remainingApps).toHaveLength(0);
    expect(remainingWelcome).toHaveLength(0);
    expect(remainingQuota).toHaveLength(1);
  });

  it(
    "enforces GC-05 CHECK constraints on job_applications and welcome_email_status",
    async () => {
      const checkUserId = makeUserId("checks");
      await db.insert(user).values({
        id: checkUserId,
        name: "Check User",
        email: `checks-${TEST_RUN_ID}@example.com`,
      });

      const baseApp = {
        userId: checkUserId,
        company: "Valid Co",
        role: "Valid Role",
        appliedDate: "2026-01-15",
      };

      const invalidAppInputs = [
        // Blank / whitespace company, role, source
        { ...baseApp, company: "" },
        { ...baseApp, company: "   " },
        { ...baseApp, role: "" },
        { ...baseApp, role: "   " },
        { ...baseApp, source: "" },
        { ...baseApp, source: "   " },
        // Oversized company, role, source (> 200)
        { ...baseApp, company: "a".repeat(201) },
        { ...baseApp, role: "a".repeat(201) },
        { ...baseApp, source: "a".repeat(201) },
        // Blank / oversized resume_label (> 120)
        { ...baseApp, resumeLabel: "   " },
        { ...baseApp, resumeLabel: "a".repeat(121) },
        // Invalid resume_url values
        { ...baseApp, resumeUrl: "javascript:alert(1)" },
        { ...baseApp, resumeUrl: "ftp://example.com/resume.pdf" },
        { ...baseApp, resumeUrl: "https://example.com/my resume.pdf" },
        { ...baseApp, resumeUrl: `https://example.com/${"a".repeat(2040)}` },
        // Oversized remarks (> 10,000)
        { ...baseApp, remarks: "x".repeat(10_001) },
      ];

      const invalidWelcomeInputs = [
        // Invalid last_error_code
        { userId: checkUserId, lastErrorCode: "lowercase_err" },
        { userId: checkUserId, lastErrorCode: "WITH SPACE" },
        { userId: checkUserId, lastErrorCode: "A".repeat(65) },
        // daily_attempt_count outside 0..3
        { userId: checkUserId, dailyAttemptCount: -1 },
        { userId: checkUserId, dailyAttemptCount: 4 },
      ];

      await Promise.all([
        ...invalidAppInputs.map((values) =>
          expectPgErrorCode(db.insert(jobApplications).values(values), "23514")
        ),
        ...invalidWelcomeInputs.map((values) =>
          expectPgErrorCode(
            db.insert(welcomeEmailStatus).values(values),
            "23514"
          )
        ),
      ]);
    },
    30_000
  );

  it("enforces GC-02 email_daily_quota.send_count bounds (0..200)", async () => {
    await db
      .insert(emailDailyQuota)
      .values({ quotaDate: "1999-01-01", sendCount: 0 })
      .onConflictDoUpdate({
        target: emailDailyQuota.quotaDate,
        set: { sendCount: 0 },
      });

    await db
      .insert(emailDailyQuota)
      .values({ quotaDate: "1999-01-02", sendCount: 200 })
      .onConflictDoUpdate({
        target: emailDailyQuota.quotaDate,
        set: { sendCount: 200 },
      });

    await expectPgErrorCode(
      db
        .insert(emailDailyQuota)
        .values({ quotaDate: "1999-01-01", sendCount: -1 })
        .onConflictDoUpdate({
          target: emailDailyQuota.quotaDate,
          set: { sendCount: -1 },
        }),
      "23514"
    );

    await expectPgErrorCode(
      db
        .insert(emailDailyQuota)
        .values({ quotaDate: "1999-01-02", sendCount: 201 })
        .onConflictDoUpdate({
          target: emailDailyQuota.quotaDate,
          set: { sendCount: 201 },
        }),
      "23514"
    );
  });
});
