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
});
