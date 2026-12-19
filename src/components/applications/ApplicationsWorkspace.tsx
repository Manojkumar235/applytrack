"use client";

import { useState } from "react";
import {
  type ApplicationStage,
  type JobApplicationDetailDto,
  type JobApplicationListItemDto,
} from "@/lib/applications/types";
import type {
  CreateApplicationInput,
  UpdateApplicationInput,
} from "@/lib/applications/validation";
import {
  ApplicationDrawer,
  type DrawerSubmitResult,
} from "./ApplicationDrawer";
import { ApplicationsCardList } from "./ApplicationsCardList";
import { ApplicationsTable } from "./ApplicationsTable";
import { DeleteApplicationModal } from "./DeleteApplicationModal";
import { FilterToolbar } from "./FilterToolbar";
import { SummaryStrip } from "./SummaryStrip";

interface ApplicationsWorkspaceProps {
  activeApplicationsForSummary: JobApplicationListItemDto[];
  visibleApplications: JobApplicationListItemDto[];
  referenceDate: string;
  view: "active" | "archived";
  stageFilter: ApplicationStage | "all";
  followUpOnly: boolean;
  isLoadingList?: boolean;
  pendingActionId?: string | null;
  enableTxtBackup: boolean;
  onViewChange: (view: "active" | "archived") => void;
  onStageChange: (stage: ApplicationStage | "all") => void;
  onFollowUpOnlyChange: (checked: boolean) => void;
  onClearFilters: () => void;
  onLoadDetail?: (id: string) => Promise<JobApplicationDetailDto | null>;
  onSubmitApplication: (
    payload: CreateApplicationInput | UpdateApplicationInput,
    editId?: string
  ) => Promise<DrawerSubmitResult>;
  onArchiveToggle: (app: JobApplicationListItemDto) => Promise<void>;
  onConfirmDelete: (
    id: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
}

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

export function ApplicationsWorkspace({
  activeApplicationsForSummary,
  visibleApplications,
  referenceDate,
  view,
  stageFilter,
  followUpOnly,
  isLoadingList = false,
  pendingActionId = null,
  enableTxtBackup,
  onViewChange,
  onStageChange,
  onFollowUpOnlyChange,
  onClearFilters,
  onLoadDetail,
  onSubmitApplication,
  onArchiveToggle,
  onConfirmDelete,
}: ApplicationsWorkspaceProps) {
  const [drawerState, setDrawerState] = useState<
    | { open: false }
    | {
        open: true;
        mode: "create" | "edit";
        item?: JobApplicationListItemDto | JobApplicationDetailDto;
      }
  >({ open: false });

  const [deleteTarget, setDeleteTarget] = useState<
    JobApplicationListItemDto | JobApplicationDetailDto | null
  >(null);

  const hasActiveFilters = stageFilter !== "all" || (view === "active" && followUpOnly);

  return (
    <div className="space-y-6">
      <SummaryStrip
        activeApplications={activeApplicationsForSummary}
        referenceDate={referenceDate}
      />

      <FilterToolbar
        view={view}
        stageFilter={stageFilter}
        followUpOnly={followUpOnly}
        onViewChange={onViewChange}
        onStageChange={onStageChange}
        onFollowUpOnlyChange={onFollowUpOnlyChange}
        onAddClick={() => setDrawerState({ open: true, mode: "create" })}
      />

      {isLoadingList ? (
        <div
          aria-label="Loading applications"
          className="space-y-3 rounded-lg border border-slate-200 bg-white p-6"
        >
          <div className="h-6 w-1/3 animate-pulse rounded bg-slate-100" />
          <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
        </div>
      ) : visibleApplications.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
          {hasActiveFilters ? (
            <>
              <h3 className="text-base font-semibold text-slate-900">
                No matching applications
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Try clearing your stage or follow-up filters to see all{" "}
                {view === "archived" ? "archived" : "active"} records.
              </p>
              <button
                type="button"
                onClick={onClearFilters}
                className={`mt-4 inline-flex items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 ${FOCUS_RING}`}
              >
                Clear filters
              </button>
            </>
          ) : view === "archived" ? (
            <>
              <h3 className="text-base font-semibold text-slate-900">
                No archived applications
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Applications you archive will appear here and remain excluded
                from active follow-up counts.
              </p>
            </>
          ) : (
            <>
              <h3 className="text-base font-semibold text-slate-900">
                No active applications yet
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Add your first job application to track stages, resume links,
                follow-up dates, and interview remarks.
              </p>
              <button
                type="button"
                onClick={() => setDrawerState({ open: true, mode: "create" })}
                className={`mt-4 inline-flex items-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 ${FOCUS_RING}`}
              >
                + Add Application
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <ApplicationsTable
            applications={visibleApplications}
            referenceDate={referenceDate}
            view={view}
            onEdit={(app) =>
              setDrawerState({ open: true, mode: "edit", item: app })
            }
            onArchiveToggle={onArchiveToggle}
            onDelete={(app) => setDeleteTarget(app)}
            pendingActionId={pendingActionId}
          />
          <ApplicationsCardList
            applications={visibleApplications}
            referenceDate={referenceDate}
            view={view}
            onEdit={(app) =>
              setDrawerState({ open: true, mode: "edit", item: app })
            }
            onArchiveToggle={onArchiveToggle}
            onDelete={(app) => setDeleteTarget(app)}
            pendingActionId={pendingActionId}
          />
        </>
      )}

      {drawerState.open && (
        <ApplicationDrawer
          key={
            drawerState.mode === "edit" && drawerState.item
              ? `edit-${drawerState.item.id}`
              : "create"
          }
          mode={drawerState.mode}
          initialItem={drawerState.item}
          defaultAppliedDate={referenceDate}
          onLoadDetail={onLoadDetail}
          onSubmit={onSubmitApplication}
          onRequestDelete={(item) => {
            setDrawerState({ open: false });
            setDeleteTarget(item);
          }}
          onClose={() => setDrawerState({ open: false })}
        />
      )}

      {deleteTarget && (
        <DeleteApplicationModal
          key={`delete-${deleteTarget.id}`}
          application={deleteTarget}
          enableTxtBackup={enableTxtBackup}
          referenceDate={referenceDate}
          onLoadDetail={onLoadDetail}
          onConfirmDelete={onConfirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
