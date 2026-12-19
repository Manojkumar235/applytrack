import { isValidCalendarDate } from "./validation";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function getLocalTodayDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatShortMonthDay(yyyyMmDd: string): string {
  if (!isValidCalendarDate(yyyyMmDd)) {
    return yyyyMmDd;
  }

  const [, monthStr, dayStr] = yyyyMmDd.split("-");
  const monthIndex = Number(monthStr) - 1;
  const monthLabel = SHORT_MONTHS[monthIndex] ?? monthStr;
  return `${monthLabel} ${dayStr}`;
}
