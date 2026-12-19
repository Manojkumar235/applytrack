import type { FollowUpStatus } from "./types";
import { isValidCalendarDate } from "./validation";

export function getUtcDateString(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function computeFollowUpStatus(
  nextFollowUpDate: string | null,
  referenceDate: string,
  options?: { archivedAt?: string | null }
): FollowUpStatus {
  if (
    options?.archivedAt !== null &&
    options?.archivedAt !== undefined
  ) {
    return "none";
  }

  if (
    !nextFollowUpDate ||
    !isValidCalendarDate(nextFollowUpDate) ||
    !isValidCalendarDate(referenceDate)
  ) {
    return "none";
  }

  if (nextFollowUpDate < referenceDate) {
    return "overdue";
  }
  if (nextFollowUpDate === referenceDate) {
    return "due_today";
  }
  return "upcoming";
}
