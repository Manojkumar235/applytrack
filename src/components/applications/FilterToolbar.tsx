"use client";

import {
  APPLICATION_STAGES,
  type ApplicationStage,
} from "@/lib/applications/types";
import { getStageLabel } from "./StageBadge";

interface FilterToolbarProps {
  view: "active" | "archived";
  stageFilter: ApplicationStage | "all";
  followUpOnly: boolean;
  onViewChange: (view: "active" | "archived") => void;
  onStageChange: (stage: ApplicationStage | "all") => void;
  onFollowUpOnlyChange: (checked: boolean) => void;
  onAddClick: () => void;
}

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

export function FilterToolbar({
  view,
  stageFilter,
  followUpOnly,
  onViewChange,
  onStageChange,
  onFollowUpOnlyChange,
  onAddClick,
}: FilterToolbarProps) {
  const isArchived = view === "archived";

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        {/* Active | Archived segmented toggle */}
        <div
          role="group"
          aria-label="Application status view"
          className="inline-flex self-start rounded-md border border-slate-200 bg-slate-100 p-0.5"
        >
          <button
            type="button"
            onClick={() => onViewChange("active")}
            aria-pressed={view === "active"}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${FOCUS_RING} ${
              view === "active"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Active
          </button>
          <button
            type="button"
            onClick={() => onViewChange("archived")}
            aria-pressed={view === "archived"}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${FOCUS_RING} ${
              view === "archived"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Archived
          </button>
        </div>

        {/* Stage filter pills */}
        <div
          role="group"
          aria-label="Filter by stage"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0"
        >
          <button
            type="button"
            onClick={() => onStageChange("all")}
            aria-pressed={stageFilter === "all"}
            className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${FOCUS_RING} ${
              stageFilter === "all"
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            All
          </button>
          {APPLICATION_STAGES.map((stage) => {
            const active = stageFilter === stage;
            return (
              <button
                key={stage}
                type="button"
                onClick={() => onStageChange(stage)}
                aria-pressed={active}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${FOCUS_RING} ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                {getStageLabel(stage)}
              </button>
            );
          })}
        </div>

        {/* Due / Overdue checkbox toggle */}
        <label
          className={`inline-flex items-center gap-2 self-start text-sm ${
            isArchived
              ? "cursor-not-allowed text-slate-400"
              : "cursor-pointer text-slate-700"
          }`}
        >
          <input
            type="checkbox"
            checked={!isArchived && followUpOnly}
            disabled={isArchived}
            onChange={(e) => onFollowUpOnlyChange(e.target.checked)}
            className={`h-4 w-4 rounded border-slate-300 text-indigo-600 ${FOCUS_RING}`}
          />
          <span className="whitespace-nowrap">Due / Overdue</span>
        </label>
      </div>

      <button
        type="button"
        onClick={onAddClick}
        className={`inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 md:w-auto ${FOCUS_RING}`}
      >
        + Add Application
      </button>
    </div>
  );
}
