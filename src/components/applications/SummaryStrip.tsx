import { computeFollowUpStatus } from "@/lib/applications/follow-up";
import type { JobApplicationListItemDto } from "@/lib/applications/types";

interface SummaryStripProps {
  activeApplications: JobApplicationListItemDto[];
  referenceDate: string;
}

export function SummaryStrip({
  activeApplications,
  referenceDate,
}: SummaryStripProps) {
  const activeCount = activeApplications.length;
  let overdueCount = 0;
  let dueTodayCount = 0;
  let interviewCount = 0;

  for (const app of activeApplications) {
    const status = computeFollowUpStatus(app.nextFollowUpDate, referenceDate, {
      archivedAt: app.archivedAt,
    });
    if (status === "overdue") overdueCount += 1;
    if (status === "due_today") dueTodayCount += 1;
    if (app.stage === "interview") interviewCount += 1;
  }

  const cards = [
    {
      label: "Active Applications",
      value: activeCount,
      valueClassName: "text-slate-900",
    },
    {
      label: "Overdue Follow-ups",
      value: overdueCount,
      valueClassName: "text-rose-700",
    },
    {
      label: "Due Today",
      value: dueTodayCount,
      valueClassName: "text-amber-700",
    },
    {
      label: "Interviews",
      value: interviewCount,
      valueClassName: "text-sky-700",
    },
  ];

  return (
    <section
      aria-label="Application summary"
      className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-lg border border-slate-200 bg-white p-4"
        >
          <p className="text-xs font-medium text-slate-500">{card.label}</p>
          <p
            suppressHydrationWarning
            className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${card.valueClassName}`}
          >
            {card.value}
          </p>
        </div>
      ))}
    </section>
  );
}
