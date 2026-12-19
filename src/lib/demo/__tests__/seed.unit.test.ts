import { describe, expect, it } from "vitest";
import { computeFollowUpStatus } from "@/lib/applications/follow-up";
import { createDemoSeedApplications } from "../seed";

describe("AT-09 demo seed applications", () => {
  it("provides 5 realistic applications covering all required UI states", () => {
    const today = "2026-03-15";
    const items = createDemoSeedApplications(today);

    expect(items).toHaveLength(5);

    const followUpStatuses = items.map((item) =>
      computeFollowUpStatus(item.nextFollowUpDate, today, {
        archivedAt: item.archivedAt,
      })
    );

    expect(followUpStatuses).toContain("overdue");
    expect(followUpStatuses).toContain("due_today");
    expect(followUpStatuses).toContain("upcoming");
    expect(followUpStatuses).toContain("none");

    expect(items.some((item) => item.hasRemarks && item.remarks.length > 0)).toBe(
      true
    );
    expect(
      items.some(
        (item) =>
          item.source === null &&
          item.resumeLabel === null &&
          item.resumeUrl === null &&
          item.nextFollowUpDate === null &&
          !item.hasRemarks
      )
    ).toBe(true);
    expect(
      items.some(
        (item) => item.company.length >= 60 && item.role.length >= 60
      )
    ).toBe(true);
  });
});
