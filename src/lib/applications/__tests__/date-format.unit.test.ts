import { describe, expect, it } from "vitest";
import { formatShortMonthDay, getLocalTodayDateString } from "../date-format";

describe("date-format helpers", () => {
  it("formats local YYYY-MM-DD strings with zero padding and leap/year boundaries", () => {
    expect(getLocalTodayDateString(new Date(2026, 0, 5, 14, 30, 0))).toBe(
      "2026-01-05"
    );
    expect(getLocalTodayDateString(new Date(2028, 1, 29, 23, 59, 59))).toBe(
      "2028-02-29"
    );
    expect(getLocalTodayDateString(new Date(2026, 11, 31, 0, 0, 0))).toBe(
      "2026-12-31"
    );
  });

  it("formats short month-day labels and falls back on invalid dates", () => {
    expect(formatShortMonthDay("2026-01-05")).toBe("Jan 05");
    expect(formatShortMonthDay("2026-12-31")).toBe("Dec 31");
    expect(formatShortMonthDay("2026-02-30")).toBe("2026-02-30");
    expect(formatShortMonthDay("invalid")).toBe("invalid");
  });
});
