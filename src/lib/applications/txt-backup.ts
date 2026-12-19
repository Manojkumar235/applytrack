import type { JobApplicationDetailDto } from "./types";

/**
 * Formats a UTF-8 plain-text backup containing ONLY the strict 10-field
 * allowlist (excluding id, userId, createdAt, updatedAt, and hasRemarks).
 */
export function buildApplicationTxtBackup(
  app: JobApplicationDetailDto
): string {
  const lines = [
    "ApplyTrack Application Backup",
    "=============================",
    `Company: ${app.company}`,
    `Role: ${app.role}`,
    `Source: ${app.source ?? "—"}`,
    `Stage: ${app.stage}`,
    `Applied Date: ${app.appliedDate}`,
    `Next Follow-Up Date: ${app.nextFollowUpDate ?? "—"}`,
    `Resume Label: ${app.resumeLabel ?? "—"}`,
    `Resume URL: ${app.resumeUrl ?? "—"}`,
    `Archived At: ${app.archivedAt ?? "—"}`,
    "",
    "Remarks:",
    app.remarks,
    "",
  ];

  return lines.join("\n");
}

export function buildBackupFilename(
  company: string,
  dateYyyyMmDd: string
): string {
  const slug = company
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");

  const safeSlug = slug || "application";
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateYyyyMmDd)
    ? dateYyyyMmDd
    : "backup";

  return `applytrack-${safeSlug}-${safeDate}.txt`;
}

export function triggerTxtDownload(content: string, filename: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
