import type { ApplicationStage } from "@/lib/applications/types";

const STAGE_STYLES: Record<
  ApplicationStage,
  { label: string; className: string }
> = {
  applied: {
    label: "Applied",
    className: "bg-slate-100 text-slate-700 border border-slate-200",
  },
  screening: {
    label: "Screening",
    className: "bg-violet-50 text-violet-700 border border-violet-200",
  },
  interview: {
    label: "Interview",
    className: "bg-sky-50 text-sky-700 border border-sky-200",
  },
  offer: {
    label: "Offer",
    className: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  rejected: {
    label: "Rejected",
    className: "bg-rose-50 text-rose-700 border border-rose-200",
  },
  withdrawn: {
    label: "Withdrawn",
    className: "bg-zinc-100 text-zinc-700 border border-zinc-200",
  },
};

export function getStageLabel(stage: ApplicationStage): string {
  return STAGE_STYLES[stage].label;
}

export function StageBadge({ stage }: { stage: ApplicationStage }) {
  const { label, className } = STAGE_STYLES[stage];
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${className}`}
    >
      {label}
    </span>
  );
}
