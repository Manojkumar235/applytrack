import { describe, expect, it } from "vitest";
import type { JobApplicationDetailDto } from "../types";
import { buildApplicationTxtBackup, buildBackupFilename } from "../txt-backup";

describe("GC-07 plain-text application backup", () => {
  it("formats strictly the 10-field allowlist and excludes internal metadata", () => {
    const sample: JobApplicationDetailDto = {
      id: "550e8400-e29b-41d4-a716-446655440000",
      company: "Northstar Cloud",
      role: "Senior Backend Engineer",
      source: "Referral",
      stage: "interview",
      appliedDate: "2026-01-10",
      resumeLabel: "Backend v4",
      resumeUrl: "https://example.com/cv.pdf",
      nextFollowUpDate: "2026-01-18",
      hasRemarks: true,
      remarks: "<script>alert(1)</script>\nRound 2 feedback",
      archivedAt: null,
      createdAt: "2026-01-10T09:00:00.000Z",
      updatedAt: "2026-01-12T12:34:56.000Z",
    };

    const output = buildApplicationTxtBackup(sample);

    expect(output).toContain("Company: Northstar Cloud");
    expect(output).toContain("Role: Senior Backend Engineer");
    expect(output).toContain("Source: Referral");
    expect(output).toContain("Stage: interview");
    expect(output).toContain("Applied Date: 2026-01-10");
    expect(output).toContain("Next Follow-Up Date: 2026-01-18");
    expect(output).toContain("Resume Label: Backend v4");
    expect(output).toContain("Resume URL: https://example.com/cv.pdf");
    expect(output).toContain("Archived At: —");
    expect(output).toContain("<script>alert(1)</script>\nRound 2 feedback");

    expect(output).not.toContain(sample.id);
    expect(output).not.toContain(sample.createdAt);
    expect(output).not.toContain(sample.updatedAt);
    expect(output).not.toContain("userId");
    expect(output).not.toContain("hasRemarks");
  });

  it("sanitizes backup filenames cleanly", () => {
    expect(buildBackupFilename("Northstar Cloud, Inc.!", "2026-01-20")).toBe(
      "applytrack-northstar-cloud-inc-2026-01-20.txt"
    );
    expect(buildBackupFilename("!!!", "2026-01-20")).toBe(
      "applytrack-application-2026-01-20.txt"
    );
    expect(buildBackupFilename("A".repeat(80), "2026-01-20")).toBe(
      `applytrack-${"a".repeat(40)}-2026-01-20.txt`
    );
  });

  it("handles adversarial filenames and malformed dates safely", () => {
    const cases: Array<[string, string, string]> = [
      ["../../etc/passwd", "2026-01-20", "applytrack-etc-passwd-2026-01-20.txt"],
      ["CON", "2026-01-20", "applytrack-con-2026-01-20.txt"],
      [
        "<script>alert(1)</script>",
        "2026-01-20",
        "applytrack-script-alert-1-script-2026-01-20.txt",
      ],
      ["🚀🔥", "2026-01-20", "applytrack-application-2026-01-20.txt"],
      ["Acme\r\n\x00Corp", "2026-01-20", "applytrack-acme-corp-2026-01-20.txt"],
      ["Acme", "not-a-date", "applytrack-acme-backup.txt"],
    ];

    for (const [company, date, expected] of cases) {
      const filename = buildBackupFilename(company, date);
      expect(filename).toBe(expected);
      expect(filename).toMatch(/^applytrack-[a-z0-9-]+-[a-z0-9-]+\.txt$/);
      expect(filename).not.toContain("..");
      expect(filename).not.toContain("/");
      expect(filename).not.toContain("\\");
    }
  });

  it("preserves formula and XSS remarks as plain text without internal fields", () => {
    const sample: JobApplicationDetailDto = {
      id: "660e8400-e29b-41d4-a716-446655440111",
      company: "Ledger Co",
      role: "QA Engineer",
      source: null,
      stage: "applied",
      appliedDate: "2026-02-01",
      resumeLabel: null,
      resumeUrl: null,
      nextFollowUpDate: null,
      hasRemarks: true,
      remarks: "=CMD|' /C calc'!A0\n<script>alert(1)</script>",
      archivedAt: null,
      createdAt: "2026-02-01T08:00:00.000Z",
      updatedAt: "2026-02-01T08:00:00.000Z",
    };

    const output = buildApplicationTxtBackup(sample);

    expect(output).toContain("=CMD|' /C calc'!A0\n<script>alert(1)</script>");
    expect(output).not.toContain(sample.id);
    expect(output).not.toContain("userId");
    expect(output).not.toContain(sample.createdAt);
    expect(output).not.toContain(sample.updatedAt);
    expect(output).not.toContain("hasRemarks");
  });
});
