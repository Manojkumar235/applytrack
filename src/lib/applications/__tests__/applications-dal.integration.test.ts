import "dotenv/config";
import { randomUUID } from "node:crypto";
import { inArray, like, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { NextRequest } from "next/server";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import * as schema from "@/db/schema";
import { POST as authPost } from "@/app/api/auth/[...all]/route";
import { GET as listAppsGet, POST as createAppPost } from "@/app/api/applications/route";
import {
  DELETE as deleteAppDelete,
  GET as getAppGet,
  PATCH as patchAppPatch,
} from "@/app/api/applications/[id]/route";
import { POST as archiveAppPost } from "@/app/api/applications/[id]/archive/route";
import { POST as unarchiveAppPost } from "@/app/api/applications/[id]/unarchive/route";
import { getUtcDateString } from "@/lib/applications/follow-up";
import type {
  JobApplicationDetailDto,
  JobApplicationListItemDto,
} from "@/lib/applications/types";

const { emailDailyQuota, rateLimit, user } = schema;

const RUN_ID = randomUUID().slice(0, 8);
const BASE_URL = "http://localhost:3000";
const VALID_PASSWORD = "ValidPassword!12345";
const TEST_IP = "198.51.100.77";

const createdEmails: string[] = [];
const usedQuotaDates = new Set<string>();

let pool: Pool;
let db: ReturnType<typeof drizzle<typeof schema>>;

let userACookie = "";
let userBId = "";
let userBCookie = "";

function makeEmail(label: string): string {
  const email = `at07-${RUN_ID}-${label}-${randomUUID().slice(0, 6)}@test.applytrack.local`;
  createdEmails.push(email.toLowerCase());
  return email;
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
    throw new Error(`Missing session cookie in Set-Cookie: ${rawCookie}`);
  }
  return match[1];
}

async function createAuthenticatedTestUser(
  name: string,
  label: string
): Promise<{ userId: string; cookie: string }> {
  const email = makeEmail(label);
  usedQuotaDates.add(getUtcDateString(new Date()));

  const response = await authPost(
    new Request(`${BASE_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE_URL,
        "x-vercel-forwarded-for": TEST_IP,
      },
      body: JSON.stringify({
        name,
        email,
        password: VALID_PASSWORD,
      }),
    })
  );

  expect(response.status).toBe(200);
  const body = (await response.json()) as { user: { id: string } };
  return {
    userId: body.user.id,
    cookie: extractSessionCookie(response),
  };
}

function makeIdContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

beforeAll(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL must be set to run AT-07 integration tests.");
  }

  pool = new Pool({ connectionString: databaseUrl });
  db = drizzle(pool, { schema });

  const userA = await createAuthenticatedTestUser("User Alpha", "user-a");
  userACookie = userA.cookie;

  const userB = await createAuthenticatedTestUser("User Beta", "user-b");
  userBId = userB.userId;
  userBCookie = userB.cookie;
}, 30_000);

afterAll(async () => {
  if (!pool) return;

  try {
    if (createdEmails.length > 0) {
      await db.delete(user).where(inArray(user.email, createdEmails));
    }

    await db
      .delete(rateLimit)
      .where(
        or(
          like(rateLimit.key, `${TEST_IP}|%`),
          like(rateLimit.key, "127.0.0.1|%"),
          like(rateLimit.key, "no-trusted-ip|%")
        )
      );

    usedQuotaDates.add(getUtcDateString(new Date()));
    await db
      .delete(emailDailyQuota)
      .where(inArray(emailDailyQuota.quotaDate, Array.from(usedQuotaDates)));
  } finally {
    await pool.end();
  }
});

describe("AT-07 applications DAL & HTTP routes integration", () => {
  it(
    "returns 401 when unauthenticated across all 7 route/method handlers",
    async () => {
      const someId = "550e8400-e29b-41d4-a716-446655440000";

      expect(
        (await listAppsGet(new NextRequest(`${BASE_URL}/api/applications`))).status
      ).toBe(401);
      expect(
        (
          await createAppPost(
            new NextRequest(`${BASE_URL}/api/applications`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({}),
            })
          )
        ).status
      ).toBe(401);
      expect(
        (
          await getAppGet(
            new NextRequest(`${BASE_URL}/api/applications/${someId}`),
            makeIdContext(someId)
          )
        ).status
      ).toBe(401);
      expect(
        (
          await patchAppPatch(
            new NextRequest(`${BASE_URL}/api/applications/${someId}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ stage: "interview" }),
            }),
            makeIdContext(someId)
          )
        ).status
      ).toBe(401);
      expect(
        (
          await deleteAppDelete(
            new NextRequest(`${BASE_URL}/api/applications/${someId}`, {
              method: "DELETE",
            }),
            makeIdContext(someId)
          )
        ).status
      ).toBe(401);
      expect(
        (
          await archiveAppPost(
            new NextRequest(`${BASE_URL}/api/applications/${someId}/archive`, {
              method: "POST",
            }),
            makeIdContext(someId)
          )
        ).status
      ).toBe(401);
      expect(
        (
          await unarchiveAppPost(
            new NextRequest(`${BASE_URL}/api/applications/${someId}/unarchive`, {
              method: "POST",
            }),
            makeIdContext(someId)
          )
        ).status
      ).toBe(401);
    },
    30_000
  );

  it(
    "returns uniform 404 for malformed UUIDs across all [id] endpoints",
    async () => {
      const badId = "not-a-uuid";

      expect(
        (
          await getAppGet(
            new NextRequest(`${BASE_URL}/api/applications/${badId}`, {
              headers: { cookie: userACookie },
            }),
            makeIdContext(badId)
          )
        ).status
      ).toBe(404);
      expect(
        (
          await patchAppPatch(
            new NextRequest(`${BASE_URL}/api/applications/${badId}`, {
              method: "PATCH",
              headers: {
                cookie: userACookie,
                "content-type": "application/json",
              },
              body: JSON.stringify({ stage: "interview" }),
            }),
            makeIdContext(badId)
          )
        ).status
      ).toBe(404);
      expect(
        (
          await deleteAppDelete(
            new NextRequest(`${BASE_URL}/api/applications/${badId}`, {
              method: "DELETE",
              headers: { cookie: userACookie },
            }),
            makeIdContext(badId)
          )
        ).status
      ).toBe(404);
      expect(
        (
          await archiveAppPost(
            new NextRequest(`${BASE_URL}/api/applications/${badId}/archive`, {
              method: "POST",
              headers: { cookie: userACookie },
            }),
            makeIdContext(badId)
          )
        ).status
      ).toBe(404);
      expect(
        (
          await unarchiveAppPost(
            new NextRequest(`${BASE_URL}/api/applications/${badId}/unarchive`, {
              method: "POST",
              headers: { cookie: userACookie },
            }),
            makeIdContext(badId)
          )
        ).status
      ).toBe(404);
    },
    30_000
  );

  it(
    "completes full CRUD, filtering, remarks privacy, archive/unarchive, and hard-delete lifecycle",
    async () => {
      const xssRemarks = "<script>alert(1)</script>\nFollow up next week";

      // 1. Create primary application (with spoofed userId ignored)
      const createRes1 = await createAppPost(
        new NextRequest(`${BASE_URL}/api/applications`, {
          method: "POST",
          headers: {
            cookie: userACookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            userId: userBId,
            company: "  Acme Corp  ",
            role: "  Senior Backend Engineer  ",
            source: "Referral",
            stage: "interview",
            appliedDate: "2026-01-10",
            resumeLabel: "Backend v4",
            resumeUrl: "https://example.com/cv.pdf",
            nextFollowUpDate: "2026-01-18",
            remarks: xssRemarks,
          }),
        })
      );
      expect(createRes1.status).toBe(201);
      const createdBody1 = (await createRes1.json()) as {
        application: JobApplicationDetailDto;
      };
      const app1 = createdBody1.application;
      expect(app1.company).toBe("Acme Corp");
      expect(app1.role).toBe("Senior Backend Engineer");
      expect(app1.hasRemarks).toBe(true);
      expect(app1.remarks).toBe(xssRemarks);
      expect("userId" in app1).toBe(false);

      // 2. Create secondary application with future follow-up & empty remarks
      const createRes2 = await createAppPost(
        new NextRequest(`${BASE_URL}/api/applications`, {
          method: "POST",
          headers: {
            cookie: userACookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            company: "Beta Labs",
            role: "Platform Engineer",
            stage: "applied",
            appliedDate: "2026-01-12",
            nextFollowUpDate: "2026-02-01",
            remarks: "",
          }),
        })
      );
      expect(createRes2.status).toBe(201);
      const app2 = (
        (await createRes2.json()) as { application: JobApplicationDetailDto }
      ).application;

      // 3. Active list excludes remarks and reports accurate hasRemarks
      const listActiveRes = await listAppsGet(
        new NextRequest(`${BASE_URL}/api/applications`, {
          headers: { cookie: userACookie },
        })
      );
      expect(listActiveRes.status).toBe(200);
      const activeItems = (
        (await listActiveRes.json()) as {
          applications: JobApplicationListItemDto[];
        }
      ).applications;
      expect(activeItems).toHaveLength(2);
      for (const item of activeItems) {
        expect("remarks" in item).toBe(false);
        expect("userId" in item).toBe(false);
      }
      expect(activeItems.find((a) => a.id === app1.id)?.hasRemarks).toBe(true);
      expect(activeItems.find((a) => a.id === app2.id)?.hasRemarks).toBe(false);

      // 4. Filter by stage & followUp=due
      const stageFilterRes = await listAppsGet(
        new NextRequest(`${BASE_URL}/api/applications?stage=interview`, {
          headers: { cookie: userACookie },
        })
      );
      expect(stageFilterRes.status).toBe(200);
      const stageItems = (
        (await stageFilterRes.json()) as {
          applications: JobApplicationListItemDto[];
        }
      ).applications;
      expect(stageItems.map((i) => i.id)).toEqual([app1.id]);

      const dueFilterRes = await listAppsGet(
        new NextRequest(
          `${BASE_URL}/api/applications?followUp=due&today=2026-01-20`,
          { headers: { cookie: userACookie } }
        )
      );
      expect(dueFilterRes.status).toBe(200);
      const dueItems = (
        (await dueFilterRes.json()) as {
          applications: JobApplicationListItemDto[];
        }
      ).applications;
      expect(dueItems.map((i) => i.id)).toEqual([app1.id]);

      // 5. Detail fetch preserves verbatim remarks
      const detailRes = await getAppGet(
        new NextRequest(`${BASE_URL}/api/applications/${app1.id}`, {
          headers: { cookie: userACookie },
        }),
        makeIdContext(app1.id)
      );
      expect(detailRes.status).toBe(200);
      const detailBody = (await detailRes.json()) as {
        application: JobApplicationDetailDto;
      };
      expect(detailBody.application.remarks).toBe(xssRemarks);

      // 6. Patch update advances updatedAt and clears nullable fields
      const patchRes = await patchAppPatch(
        new NextRequest(`${BASE_URL}/api/applications/${app1.id}`, {
          method: "PATCH",
          headers: {
            cookie: userACookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            stage: "offer",
            source: "",
            resumeUrl: null,
            nextFollowUpDate: "",
          }),
        }),
        makeIdContext(app1.id)
      );
      expect(patchRes.status).toBe(200);
      const patched = (
        (await patchRes.json()) as { application: JobApplicationDetailDto }
      ).application;
      expect(patched.stage).toBe("offer");
      expect(patched.source).toBeNull();
      expect(patched.resumeUrl).toBeNull();
      expect(patched.nextFollowUpDate).toBeNull();
      expect(Date.parse(patched.updatedAt)).toBeGreaterThanOrEqual(
        Date.parse(app1.updatedAt)
      );

      // 7. Archive moves record to archived list
      const archiveRes = await archiveAppPost(
        new NextRequest(`${BASE_URL}/api/applications/${app1.id}/archive`, {
          method: "POST",
          headers: { cookie: userACookie },
        }),
        makeIdContext(app1.id)
      );
      expect(archiveRes.status).toBe(200);
      const archivedApp = (
        (await archiveRes.json()) as { application: JobApplicationDetailDto }
      ).application;
      expect(archivedApp.archivedAt).not.toBeNull();

      const activeAfterArchive = (
        (await (
          await listAppsGet(
            new NextRequest(`${BASE_URL}/api/applications`, {
              headers: { cookie: userACookie },
            })
          )
        ).json()) as { applications: JobApplicationListItemDto[] }
      ).applications;
      expect(activeAfterArchive.map((i) => i.id)).toEqual([app2.id]);

      const archivedList = (
        (await (
          await listAppsGet(
            new NextRequest(`${BASE_URL}/api/applications?archived=true`, {
              headers: { cookie: userACookie },
            })
          )
        ).json()) as { applications: JobApplicationListItemDto[] }
      ).applications;
      expect(archivedList.map((i) => i.id)).toEqual([app1.id]);

      // 8. Unarchive restores to active list
      const unarchiveRes = await unarchiveAppPost(
        new NextRequest(`${BASE_URL}/api/applications/${app1.id}/unarchive`, {
          method: "POST",
          headers: { cookie: userACookie },
        }),
        makeIdContext(app1.id)
      );
      expect(unarchiveRes.status).toBe(200);
      const unarchivedApp = (
        (await unarchiveRes.json()) as { application: JobApplicationDetailDto }
      ).application;
      expect(unarchivedApp.archivedAt).toBeNull();

      // 9. Hard delete removes record permanently
      const deleteRes = await deleteAppDelete(
        new NextRequest(`${BASE_URL}/api/applications/${app1.id}`, {
          method: "DELETE",
          headers: { cookie: userACookie },
        }),
        makeIdContext(app1.id)
      );
      expect(deleteRes.status).toBe(200);
      expect(await deleteRes.json()).toEqual({ deleted: true, id: app1.id });

      const getAfterDelete = await getAppGet(
        new NextRequest(`${BASE_URL}/api/applications/${app1.id}`, {
          headers: { cookie: userACookie },
        }),
        makeIdContext(app1.id)
      );
      expect(getAfterDelete.status).toBe(404);
    },
    30_000
  );

  it(
    "enforces strict cross-user IDOR isolation (GC-04)",
    async () => {
      // User B creates a private application
      const createBRes = await createAppPost(
        new NextRequest(`${BASE_URL}/api/applications`, {
          method: "POST",
          headers: {
            cookie: userBCookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            company: "Secret Corp",
            role: "Security Architect",
            stage: "screening",
            appliedDate: "2026-01-15",
            remarks: "Confidential salary expectations",
          }),
        })
      );
      expect(createBRes.status).toBe(201);
      const userBApp = (
        (await createBRes.json()) as { application: JobApplicationDetailDto }
      ).application;

      // User A receives uniform 404 across GET, PATCH, archive, unarchive, DELETE
      const idorGet = await getAppGet(
        new NextRequest(`${BASE_URL}/api/applications/${userBApp.id}`, {
          headers: { cookie: userACookie },
        }),
        makeIdContext(userBApp.id)
      );
      expect(idorGet.status).toBe(404);

      const idorPatch = await patchAppPatch(
        new NextRequest(`${BASE_URL}/api/applications/${userBApp.id}`, {
          method: "PATCH",
          headers: {
            cookie: userACookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            company: "Hacked Corp",
            remarks: "Overwritten",
          }),
        }),
        makeIdContext(userBApp.id)
      );
      expect(idorPatch.status).toBe(404);

      const idorArchive = await archiveAppPost(
        new NextRequest(`${BASE_URL}/api/applications/${userBApp.id}/archive`, {
          method: "POST",
          headers: { cookie: userACookie },
        }),
        makeIdContext(userBApp.id)
      );
      expect(idorArchive.status).toBe(404);

      const idorUnarchive = await unarchiveAppPost(
        new NextRequest(`${BASE_URL}/api/applications/${userBApp.id}/unarchive`, {
          method: "POST",
          headers: { cookie: userACookie },
        }),
        makeIdContext(userBApp.id)
      );
      expect(idorUnarchive.status).toBe(404);

      const idorDelete = await deleteAppDelete(
        new NextRequest(`${BASE_URL}/api/applications/${userBApp.id}`, {
          method: "DELETE",
          headers: { cookie: userACookie },
        }),
        makeIdContext(userBApp.id)
      );
      expect(idorDelete.status).toBe(404);

      // User A never sees User B's application in active or archived lists
      const userAActive = (
        (await (
          await listAppsGet(
            new NextRequest(`${BASE_URL}/api/applications`, {
              headers: { cookie: userACookie },
            })
          )
        ).json()) as { applications: JobApplicationListItemDto[] }
      ).applications;
      const userAArchived = (
        (await (
          await listAppsGet(
            new NextRequest(`${BASE_URL}/api/applications?archived=true`, {
              headers: { cookie: userACookie },
            })
          )
        ).json()) as { applications: JobApplicationListItemDto[] }
      ).applications;
      expect(userAActive.some((item) => item.id === userBApp.id)).toBe(false);
      expect(userAArchived.some((item) => item.id === userBApp.id)).toBe(false);

      // User B's record remains completely untouched
      const userBVerifyRes = await getAppGet(
        new NextRequest(`${BASE_URL}/api/applications/${userBApp.id}`, {
          headers: { cookie: userBCookie },
        }),
        makeIdContext(userBApp.id)
      );
      expect(userBVerifyRes.status).toBe(200);
      const userBVerify = (
        (await userBVerifyRes.json()) as {
          application: JobApplicationDetailDto;
        }
      ).application;
      expect(userBVerify.company).toBe("Secret Corp");
      expect(userBVerify.remarks).toBe("Confidential salary expectations");
      expect(userBVerify.stage).toBe("screening");
      expect(userBVerify.archivedAt).toBeNull();
    },
    30_000
  );
});
