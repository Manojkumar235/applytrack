import { formatShortMonthDay } from "@/lib/applications/date-format";
import { computeFollowUpStatus } from "@/lib/applications/follow-up";

interface FollowUpBadgeProps {
  nextFollowUpDate: string | null;
  referenceDate: string;
  archivedAt?: string | null;
}

export function FollowUpBadge({
  nextFollowUpDate,
  referenceDate,
  archivedAt,
}: FollowUpBadgeProps) {
  const status = computeFollowUpStatus(nextFollowUpDate, referenceDate, {
    archivedAt,
  });

  if (status === "overdue" && nextFollowUpDate) {
    return (
      <span
        suppressHydrationWarning
        className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 tabular-nums"
      >
        Overdue ({formatShortMonthDay(nextFollowUpDate)})
      </span>
    );
  }

  if (status === "due_today") {
    return (
      <span
        suppressHydrationWarning
        className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800"
      >
        Due today
      </span>
    );
  }

  if (status === "upcoming" && nextFollowUpDate) {
    return (
      <span suppressHydrationWarning className="text-sm text-slate-700 tabular-nums">
        {formatShortMonthDay(nextFollowUpDate)}
      </span>
    );
  }

  return <span className="text-sm text-slate-400">—</span>;
}
