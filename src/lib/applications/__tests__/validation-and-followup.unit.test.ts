import { describe, expect, it } from "vitest";
import { computeFollowUpStatus, getUtcDateString } from "../follow-up";
import {
  COMPANY_MAX_LENGTH,
  REMARKS_MAX_LENGTH,
  RESUME_LABEL_MAX_LENGTH,
  RESUME_URL_MAX_LENGTH,
  ROLE_MAX_LENGTH,
  SOURCE_MAX_LENGTH,
  createApplicationSchema,
  isSafeExternalUrl,
  isValidCalendarDate,
  isValidUuid,
  listApplicationsQuerySchema,
  updateApplicationSchema,
} from "../validation";

describe("application validation & URL safety", () => {
  it("validates UUIDs and calendar dates including leap years", () => {
    expect(isValidUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidUuid("not-a-uuid")).toBe(false);
    expect(isValidUuid("550e8400-e29b-41d4-a716-44665544000")).toBe(false);

    expect(isValidCalendarDate("2024-02-29")).toBe(true);
    expect(isValidCalendarDate("2025-02-29")).toBe(false);
    expect(isValidCalendarDate("2026-02-30")).toBe(false);
    expect(isValidCalendarDate("2026-13-01")).toBe(false);
    expect(isValidCalendarDate("2026-1-1")).toBe(false);
  });

  it("enforces GC-05 safe external URL checks", () => {
    expect(isSafeExternalUrl("https://example.com/resume.pdf")).toBe(true);
    expect(isSafeExternalUrl("http://docs.example.org/cv?v=2#top")).toBe(true);

    const unsafeUrls = [
      "",
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "//evil.com/resume.pdf",
      "https://user:pass@example.com/resume.pdf",
      "https://example.com/my resume.pdf",
      "https://example.com/bad\nurl",
      "https://example.com/bad\x00url",
      `https://example.com/${"a".repeat(RESUME_URL_MAX_LENGTH)}`,
    ];

    for (const candidate of unsafeUrls) {
      expect(isSafeExternalUrl(candidate)).toBe(false);
    }
  });

  it("validates createApplicationSchema bounds, strips unknown fields, and preserves raw remarks", () => {
    const valid = createApplicationSchema.parse({
      userId: "spoofed-user",
      id: "spoofed-id",
      archivedAt: "2026-01-01T00:00:00.000Z",
      company: "  Acme Corp  ",
      role: "  Staff Engineer  ",
      source: "   ",
      appliedDate: "2024-02-29",
      resumeLabel: "  Main CV  ",
      resumeUrl: "https://example.com/cv.pdf",
      nextFollowUpDate: "",
      remarks: "  <script>alert(1)</script>\nKeep whitespace  ",
    });

    expect(valid).toEqual({
      company: "Acme Corp",
      role: "Staff Engineer",
      source: null,
      stage: "applied",
      appliedDate: "2024-02-29",
      resumeLabel: "Main CV",
      resumeUrl: "https://example.com/cv.pdf",
      nextFollowUpDate: null,
      remarks: "  <script>alert(1)</script>\nKeep whitespace  ",
    });
    expect("userId" in valid).toBe(false);
    expect("id" in valid).toBe(false);
    expect("archivedAt" in valid).toBe(false);

    const base = {
      company: "Acme",
      role: "Engineer",
      appliedDate: "2026-01-15",
    };

    expect(createApplicationSchema.safeParse({ ...base, company: "" }).success).toBe(false);
    expect(createApplicationSchema.safeParse({ ...base, company: "   " }).success).toBe(false);
    expect(
      createApplicationSchema.safeParse({
        ...base,
        company: "a".repeat(COMPANY_MAX_LENGTH + 1),
      }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({
        ...base,
        role: "a".repeat(ROLE_MAX_LENGTH + 1),
      }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({
        ...base,
        source: "a".repeat(SOURCE_MAX_LENGTH + 1),
      }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({
        ...base,
        resumeLabel: "a".repeat(RESUME_LABEL_MAX_LENGTH + 1),
      }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({ ...base, company: "Acme\nInc" }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({ ...base, role: "Eng\u2028" }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({ ...base, stage: "hired" }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({ ...base, appliedDate: "2026-02-30" }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({ ...base, appliedDate: "2025-02-29" }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({
        ...base,
        resumeUrl: "javascript:alert(1)",
      }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({
        ...base,
        remarks: "a".repeat(REMARKS_MAX_LENGTH + 1),
      }).success
    ).toBe(false);
    expect(
      createApplicationSchema.safeParse({
        ...base,
        remarks: "bad\u0000text",
      }).success
    ).toBe(false);
  });

  it("enforces updateApplicationSchema partial semantics and nullable clearing", () => {
    expect(updateApplicationSchema.safeParse({}).success).toBe(false);
    expect(
      updateApplicationSchema.safeParse({ userId: "spoofed" }).success
    ).toBe(false);

    const parsed = updateApplicationSchema.parse({
      stage: "interview",
      source: "",
      resumeLabel: null,
      resumeUrl: "   ",
      nextFollowUpDate: "",
    });

    expect(parsed).toEqual({
      company: undefined,
      role: undefined,
      source: null,
      stage: "interview",
      appliedDate: undefined,
      resumeLabel: null,
      resumeUrl: null,
      nextFollowUpDate: null,
      remarks: undefined,
    });
  });

  it("validates listApplicationsQuerySchema", () => {
    expect(listApplicationsQuerySchema.safeParse({}).success).toBe(true);
    expect(
      listApplicationsQuerySchema.safeParse({
        archived: "false",
        stage: "offer",
        followUp: "due",
        today: "2026-03-01",
      }).success
    ).toBe(true);
    expect(
      listApplicationsQuerySchema.safeParse({ archived: "yes" }).success
    ).toBe(false);
    expect(
      listApplicationsQuerySchema.safeParse({ followUp: "all" }).success
    ).toBe(false);
    expect(
      listApplicationsQuerySchema.safeParse({ today: "2026-02-30" }).success
    ).toBe(false);
  });
});

describe("follow-up status computation", () => {
  it("computes overdue, due_today, upcoming, and none deterministically", () => {
    expect(getUtcDateString(new Date("2026-04-15T23:59:59.000Z"))).toBe(
      "2026-04-15"
    );
    expect(computeFollowUpStatus("2026-04-14", "2026-04-15")).toBe("overdue");
    expect(computeFollowUpStatus("2026-04-15", "2026-04-15")).toBe("due_today");
    expect(computeFollowUpStatus("2026-04-16", "2026-04-15")).toBe("upcoming");
    expect(computeFollowUpStatus(null, "2026-04-15")).toBe("none");
    expect(
      computeFollowUpStatus("2026-04-14", "2026-04-15", {
        archivedAt: "2026-04-10T00:00:00.000Z",
      })
    ).toBe("none");
  });
});
