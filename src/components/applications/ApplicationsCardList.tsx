"use client";

import type { JobApplicationListItemDto } from "@/lib/applications/types";
import { isSafeExternalUrl } from "@/lib/applications/validation";
import { FollowUpBadge } from "./FollowUpBadge";
import { StageBadge } from "./StageBadge";

interface ApplicationsCardListProps {
  applications: JobApplicationListItemDto[];
  referenceDate: string;
  view: "active" | "archived";
  onEdit: (app: JobApplicationListItemDto) => void;
  onArchiveToggle: (app: JobApplicationListItemDto) => void;
  onDelete: (app: JobApplicationListItemDto) => void;
  pendingActionId?: string | null;
}

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

function ExternalLinkIcon() {
  return (
    <svg
      className="h-3.5 w-3.5 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function NotesIcon() {
  return (
    <span
      role="img"
      aria-label="Has interview remarks"
      title="Has interview remarks"
      className="inline-flex items-center text-slate-400"
    >
      <svg
        className="h-4 w-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
      </svg>
    </span>
  );
}

export function ApplicationsCardList({
  applications,
  referenceDate,
  view,
  onEdit,
  onArchiveToggle,
  onDelete,
  pendingActionId,
}: ApplicationsCardListProps) {
  return (
    <div className="space-y-3 md:hidden">
      {applications.map((app) => {
        const hasSafeUrl = Boolean(
          app.resumeUrl && isSafeExternalUrl(app.resumeUrl)
        );
        const isPending = pendingActionId === app.id;

        return (
          <article
            key={app.id}
            className="rounded-lg border border-slate-200 bg-white p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-base font-semibold text-slate-900">
                  {app.company}
                </h3>
                <p className="truncate text-sm text-slate-700">{app.role}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {app.hasRemarks && <NotesIcon />}
                <StageBadge stage={app.stage} />
              </div>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <div>
                <dt className="text-slate-500">Applied</dt>
                <dd className="mt-0.5 font-medium text-slate-700 tabular-nums">
                  {app.appliedDate}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Next Follow-Up</dt>
                <dd className="mt-0.5">
                  <FollowUpBadge
                    nextFollowUpDate={app.nextFollowUpDate}
                    referenceDate={referenceDate}
                    archivedAt={app.archivedAt}
                  />
                </dd>
              </div>
              {app.source && (
                <div>
                  <dt className="text-slate-500">Source</dt>
                  <dd className="mt-0.5 truncate text-slate-700">
                    {app.source}
                  </dd>
                </div>
              )}
              {(hasSafeUrl || app.resumeLabel) && (
                <div>
                  <dt className="text-slate-500">Resume</dt>
                  <dd className="mt-0.5 truncate">
                    {hasSafeUrl && app.resumeUrl ? (
                      <a
                        href={app.resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex max-w-full items-center gap-1 text-indigo-600 hover:underline ${FOCUS_RING}`}
                      >
                        <span className="truncate">
                          {app.resumeLabel || "Resume link"}
                        </span>
                        <ExternalLinkIcon />
                      </a>
                    ) : (
                      <span className="text-slate-700">{app.resumeLabel}</span>
                    )}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                disabled={isPending}
                onClick={() => onEdit(app)}
                className={`min-h-[40px] flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 ${FOCUS_RING}`}
              >
                Edit
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => onArchiveToggle(app)}
                className={`min-h-[40px] flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 ${FOCUS_RING}`}
              >
                {view === "archived" ? "Unarchive" : "Archive"}
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => onDelete(app)}
                className={`min-h-[40px] flex-1 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 ${FOCUS_RING}`}
              >
                Delete
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
