"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { DrawerSubmitResult } from "@/components/applications/ApplicationDrawer";
import { ApplicationsWorkspace } from "@/components/applications/ApplicationsWorkspace";
import { getLocalTodayDateString } from "@/lib/applications/date-format";
import { computeFollowUpStatus } from "@/lib/applications/follow-up";
import type {
  ApplicationStage,
  JobApplicationDetailDto,
  JobApplicationListItemDto,
} from "@/lib/applications/types";
import type {
  CreateApplicationInput,
  UpdateApplicationInput,
} from "@/lib/applications/validation";
import { createDemoSeedApplications } from "@/lib/demo/seed";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

export function DemoClient() {
  const [referenceDate] = useState(() => getLocalTodayDateString());
  const [applications, setApplications] = useState<JobApplicationDetailDto[]>(
    () => createDemoSeedApplications(getLocalTodayDateString())
  );

  const [view, setView] = useState<"active" | "archived">("active");
  const [stageFilter, setStageFilter] = useState<ApplicationStage | "all">(
    "all"
  );
  const [followUpOnly, setFollowUpOnly] = useState(false);

  const activeApplicationsForSummary = useMemo(
    () => applications.filter((app) => app.archivedAt === null),
    [applications]
  );

  const visibleApplications = useMemo(() => {
    const filtered = applications.filter((app) => {
      if (view === "archived") {
        if (app.archivedAt === null) return false;
      } else {
        if (app.archivedAt !== null) return false;
        if (followUpOnly) {
          const status = computeFollowUpStatus(
            app.nextFollowUpDate,
            referenceDate,
            { archivedAt: app.archivedAt }
          );
          if (status !== "overdue" && status !== "due_today") return false;
        }
      }

      if (stageFilter !== "all" && app.stage !== stageFilter) {
        return false;
      }

      return true;
    });

    if (view === "archived") {
      return [...filtered].sort((a, b) =>
        (b.archivedAt ?? "").localeCompare(a.archivedAt ?? "")
      );
    }

    if (followUpOnly) {
      return [...filtered].sort((a, b) =>
        (a.nextFollowUpDate ?? "").localeCompare(b.nextFollowUpDate ?? "")
      );
    }

    return [...filtered].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [applications, followUpOnly, referenceDate, stageFilter, view]);

  function handleViewChange(nextView: "active" | "archived") {
    setView(nextView);
    if (nextView === "archived") {
      setFollowUpOnly(false);
    }
  }

  function handleClearFilters() {
    setStageFilter("all");
    setFollowUpOnly(false);
  }

  function handleResetDemo() {
    const freshToday = getLocalTodayDateString();
    setApplications(createDemoSeedApplications(freshToday));
    setView("active");
    setStageFilter("all");
    setFollowUpOnly(false);
  }

  async function handleSubmitApplication(
    payload: CreateApplicationInput | UpdateApplicationInput,
    editId?: string
  ): Promise<DrawerSubmitResult> {
    const nowIso = new Date().toISOString();

    if (!editId) {
      const createdInput = payload as CreateApplicationInput;
      const newApp: JobApplicationDetailDto = {
        id: `demo-app-${crypto.randomUUID().slice(0, 8)}`,
        company: createdInput.company,
        role: createdInput.role,
        source: createdInput.source,
        stage: createdInput.stage,
        appliedDate: createdInput.appliedDate,
        resumeLabel: createdInput.resumeLabel,
        resumeUrl: createdInput.resumeUrl,
        nextFollowUpDate: createdInput.nextFollowUpDate,
        hasRemarks: createdInput.remarks.length > 0,
        remarks: createdInput.remarks,
        archivedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setApplications((prev) => [newApp, ...prev]);
      if (view === "archived") {
        setView("active");
        setStageFilter("all");
        setFollowUpOnly(false);
      }
      return { ok: true };
    }

    const updateInput = payload as UpdateApplicationInput;
    setApplications((prev) =>
      prev.map((app) => {
        if (app.id !== editId) return app;
        const nextRemarks =
          updateInput.remarks !== undefined ? updateInput.remarks : app.remarks;
        return {
          ...app,
          company:
            updateInput.company !== undefined
              ? updateInput.company
              : app.company,
          role: updateInput.role !== undefined ? updateInput.role : app.role,
          source:
            updateInput.source !== undefined ? updateInput.source : app.source,
          stage:
            updateInput.stage !== undefined ? updateInput.stage : app.stage,
          appliedDate:
            updateInput.appliedDate !== undefined
              ? updateInput.appliedDate
              : app.appliedDate,
          resumeLabel:
            updateInput.resumeLabel !== undefined
              ? updateInput.resumeLabel
              : app.resumeLabel,
          resumeUrl:
            updateInput.resumeUrl !== undefined
              ? updateInput.resumeUrl
              : app.resumeUrl,
          nextFollowUpDate:
            updateInput.nextFollowUpDate !== undefined
              ? updateInput.nextFollowUpDate
              : app.nextFollowUpDate,
          remarks: nextRemarks,
          hasRemarks: nextRemarks.length > 0,
          updatedAt: nowIso,
        };
      })
    );
    return { ok: true };
  }

  async function handleArchiveToggle(app: JobApplicationListItemDto) {
    const nowIso = new Date().toISOString();
    setApplications((prev) =>
      prev.map((item) =>
        item.id === app.id
          ? {
              ...item,
              archivedAt: view === "archived" ? null : nowIso,
              updatedAt: nowIso,
            }
          : item
      )
    );
  }

  async function handleConfirmDelete(
    id: string
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    setApplications((prev) => prev.filter((item) => item.id !== id));
    return { ok: true };
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-1.5 px-2.5 sm:gap-4 sm:px-6">
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-6">
            <Link
              href="/"
              className={`shrink-0 whitespace-nowrap text-xs font-semibold tracking-tight text-slate-900 sm:text-base ${FOCUS_RING}`}
            >
              ApplyTrack
            </Link>
            <nav aria-label="Demo navigation" className="flex items-center gap-1.5 sm:gap-4">
              <Link
                href="/demo"
                aria-current="page"
                className={`flex h-14 shrink-0 items-center whitespace-nowrap border-b-2 border-indigo-600 px-0.5 text-[11px] font-medium text-slate-900 sm:px-1 sm:text-sm ${FOCUS_RING}`}
              >
                Demo Sandbox
              </Link>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            <Link
              href="/sign-in"
              className={`whitespace-nowrap rounded-md px-1.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 sm:px-3 sm:text-sm ${FOCUS_RING}`}
            >
              Sign In
            </Link>
            <Link
              href="/sign-up"
              className={`whitespace-nowrap rounded-md bg-indigo-600 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-700 sm:px-3.5 sm:text-sm ${FOCUS_RING}`}
            >
              Create free account
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-3 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-950 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-medium">
            Demo Sandbox — Changes stay in this browser tab only and reset on
            refresh.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleResetDemo}
              className={`rounded-md border border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-900 hover:bg-indigo-100/50 ${FOCUS_RING}`}
            >
              Reset Demo
            </button>
            <Link
              href="/sign-up"
              className={`rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 ${FOCUS_RING}`}
            >
              Sign up to save
            </Link>
          </div>
        </div>

        <ApplicationsWorkspace
          activeApplicationsForSummary={activeApplicationsForSummary}
          visibleApplications={visibleApplications}
          referenceDate={referenceDate}
          view={view}
          stageFilter={stageFilter}
          followUpOnly={followUpOnly}
          enableTxtBackup={false}
          onViewChange={handleViewChange}
          onStageChange={setStageFilter}
          onFollowUpOnlyChange={setFollowUpOnly}
          onClearFilters={handleClearFilters}
          onSubmitApplication={handleSubmitApplication}
          onArchiveToggle={handleArchiveToggle}
          onConfirmDelete={handleConfirmDelete}
        />
      </main>
    </div>
  );
}
