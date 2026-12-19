"use client";

import type { JobApplicationListItemDto } from "@/lib/applications/types";
import { isSafeExternalUrl } from "@/lib/applications/validation";
import { FollowUpBadge } from "./FollowUpBadge";
import { StageBadge } from "./StageBadge";

interface ApplicationsTableProps {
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

export function ApplicationsTable({
  applications,
  referenceDate,
  view,
  onEdit,
  onArchiveToggle,
  onDelete,
  pendingActionId,
}: ApplicationsTableProps) {
  return (
    <div className="hidden overflow-x-auto rounded-lg border border-slate-200 bg-white md:block">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
            <th scope="col" className="px-4 py-3">
              Company
            </th>
            <th scope="col" className="px-4 py-3">
              Role
            </th>
            <th scope="col" className="px-4 py-3">
              Source
            </th>
            <th scope="col" className="px-4 py-3">
              Applied
            </th>
            <th scope="col" className="px-4 py-3">
              Stage
            </th>
            <th scope="col" className="px-4 py-3">
              Resume
            </th>
            <th scope="col" className="px-4 py-3">
              Next Follow-Up
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {applications.map((app) => {
            const hasSafeUrl = Boolean(
              app.resumeUrl && isSafeExternalUrl(app.resumeUrl)
            );
            const isPending = pendingActionId === app.id;

            return (
              <tr key={app.id} className="hover:bg-slate-50/75">
                <td className="max-w-[180px] truncate px-4 py-3 font-medium text-slate-900">
                  <span title={app.company}>{app.company}</span>
                </td>
                <td className="max-w-[200px] truncate px-4 py-3 text-slate-700">
                  <span title={app.role}>{app.role}</span>
                </td>
                <td className="max-w-[130px] truncate px-4 py-3 text-slate-600">
                  {app.source ? (
                    <span title={app.source}>{app.source}</span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-600 tabular-nums">
                  {app.appliedDate}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <StageBadge stage={app.stage} />
                </td>
                <td className="max-w-[150px] truncate px-4 py-3">
                  {hasSafeUrl && app.resumeUrl ? (
                    <a
                      href={app.resumeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex max-w-full items-center gap-1 text-indigo-600 hover:text-indigo-700 hover:underline ${FOCUS_RING}`}
                      title={app.resumeLabel || "Resume link"}
                    >
                      <span className="truncate">
                        {app.resumeLabel || "Resume link"}
                      </span>
                      <ExternalLinkIcon />
                    </a>
                  ) : app.resumeLabel ? (
                    <span className="text-slate-700" title={app.resumeLabel}>
                      {app.resumeLabel}
                    </span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <FollowUpBadge
                    nextFollowUpDate={app.nextFollowUpDate}
                    referenceDate={referenceDate}
                    archivedAt={app.archivedAt}
                  />
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <div className="inline-flex items-center justify-end gap-2">
                    {app.hasRemarks && <NotesIcon />}
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => onEdit(app)}
                      className={`rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 ${FOCUS_RING}`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => onArchiveToggle(app)}
                      className={`rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 ${FOCUS_RING}`}
                    >
                      {view === "archived" ? "Unarchive" : "Archive"}
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => onDelete(app)}
                      className={`rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 ${FOCUS_RING}`}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
