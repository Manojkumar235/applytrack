"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import type { DrawerSubmitResult } from "@/components/applications/ApplicationDrawer";
import { ApplicationsWorkspace } from "@/components/applications/ApplicationsWorkspace";
import { getLocalTodayDateString } from "@/lib/applications/date-format";
import type {
  ApplicationStage,
  JobApplicationDetailDto,
  JobApplicationListItemDto,
} from "@/lib/applications/types";
import type {
  CreateApplicationInput,
  UpdateApplicationInput,
} from "@/lib/applications/validation";
import { authClient } from "@/lib/auth/client";
import type { WelcomeEmailStatusDto } from "@/lib/email/types";
import { WelcomeEmailBanner } from "./WelcomeEmailBanner";

interface DashboardClientProps {
  userName: string;
  initialApplications: JobApplicationListItemDto[];
  initialWelcomeStatus: WelcomeEmailStatusDto;
}

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

function toListItem(app: JobApplicationDetailDto): JobApplicationListItemDto {
  return {
    id: app.id,
    company: app.company,
    role: app.role,
    source: app.source,
    stage: app.stage,
    appliedDate: app.appliedDate,
    resumeLabel: app.resumeLabel,
    resumeUrl: app.resumeUrl,
    nextFollowUpDate: app.nextFollowUpDate,
    hasRemarks: app.hasRemarks,
    archivedAt: app.archivedAt,
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
  };
}

export function DashboardClient({
  userName,
  initialApplications,
  initialWelcomeStatus,
}: DashboardClientProps) {
  const router = useRouter();
  const [referenceDate] = useState(() => getLocalTodayDateString());

  const [activeForSummary, setActiveForSummary] =
    useState<JobApplicationListItemDto[]>(initialApplications);
  const [visibleApplications, setVisibleApplications] =
    useState<JobApplicationListItemDto[]>(initialApplications);

  const [view, setView] = useState<"active" | "archived">("active");
  const [stageFilter, setStageFilter] = useState<ApplicationStage | "all">(
    "all"
  );
  const [followUpOnly, setFollowUpOnly] = useState(false);

  const [isLoadingList, setIsLoadingList] = useState(false);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleUnauthorized = useCallback(() => {
    router.push("/sign-in");
    router.refresh();
  }, [router]);

  const fetchApplications = useCallback(
    async (params: {
      nextView: "active" | "archived";
      nextStage: ApplicationStage | "all";
      nextFollowUp: boolean;
    }) => {
      setIsLoadingList(true);
      setBannerError(null);

      try {
        const searchParams = new URLSearchParams();
        searchParams.set("archived", params.nextView === "archived" ? "true" : "false");
        if (params.nextStage !== "all") {
          searchParams.set("stage", params.nextStage);
        }
        if (params.nextView === "active" && params.nextFollowUp) {
          searchParams.set("followUp", "due");
          searchParams.set("today", referenceDate);
        }

        const [filteredRes, activeAllRes] = await Promise.all([
          fetch(`/api/applications?${searchParams.toString()}`),
          params.nextView === "active" &&
          params.nextStage === "all" &&
          !params.nextFollowUp
            ? Promise.resolve(null)
            : fetch("/api/applications?archived=false"),
        ]);

        if (
          filteredRes.status === 401 ||
          (activeAllRes && activeAllRes.status === 401)
        ) {
          handleUnauthorized();
          return;
        }

        if (!filteredRes.ok) {
          throw new Error("Failed to load applications");
        }

        const filteredData = (await filteredRes.json()) as {
          applications: JobApplicationListItemDto[];
        };
        setVisibleApplications(filteredData.applications);

        if (activeAllRes === null) {
          setActiveForSummary(filteredData.applications);
        } else if (activeAllRes.ok) {
          const activeData = (await activeAllRes.json()) as {
            applications: JobApplicationListItemDto[];
          };
          setActiveForSummary(activeData.applications);
        }
      } catch {
        setBannerError("Could not refresh your applications. Please try again.");
      } finally {
        setIsLoadingList(false);
      }
    },
    [handleUnauthorized, referenceDate]
  );

  function handleViewChange(nextView: "active" | "archived") {
    const nextFollowUp = nextView === "archived" ? false : followUpOnly;
    setView(nextView);
    if (nextView === "archived") {
      setFollowUpOnly(false);
    }
    void fetchApplications({
      nextView,
      nextStage: stageFilter,
      nextFollowUp,
    });
  }

  function handleStageChange(nextStage: ApplicationStage | "all") {
    setStageFilter(nextStage);
    void fetchApplications({
      nextView: view,
      nextStage,
      nextFollowUp: followUpOnly,
    });
  }

  function handleFollowUpOnlyChange(checked: boolean) {
    setFollowUpOnly(checked);
    void fetchApplications({
      nextView: view,
      nextStage: stageFilter,
      nextFollowUp: checked,
    });
  }

  function handleClearFilters() {
    setStageFilter("all");
    setFollowUpOnly(false);
    void fetchApplications({
      nextView: view,
      nextStage: "all",
      nextFollowUp: false,
    });
  }

  const handleLoadDetail = useCallback(
    async (id: string): Promise<JobApplicationDetailDto | null> => {
      const response = await fetch(`/api/applications/${id}`);
      if (response.status === 401) {
        handleUnauthorized();
        return null;
      }
      if (response.status === 404) {
        return null;
      }
      if (!response.ok) {
        throw new Error("Failed to load application details.");
      }
      const data = (await response.json()) as {
        application: JobApplicationDetailDto;
      };
      return data.application;
    },
    [handleUnauthorized]
  );

  async function handleSubmitApplication(
    payload: CreateApplicationInput | UpdateApplicationInput,
    editId?: string
  ): Promise<DrawerSubmitResult> {
    const isEdit = Boolean(editId);
    const url = isEdit ? `/api/applications/${editId}` : "/api/applications";
    const method = isEdit ? "PATCH" : "POST";

    const response = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (response.status === 401) {
      handleUnauthorized();
      return { ok: false, formError: "Session expired." };
    }

    if (response.status === 400) {
      const errBody = (await response.json()) as {
        error?: string;
        fieldErrors?: Record<string, string[] | undefined>;
        formErrors?: string[];
      };
      return {
        ok: false,
        formError: errBody.formErrors?.[0] ?? errBody.error ?? "Validation failed.",
        fieldErrors: errBody.fieldErrors,
      };
    }

    if (response.status === 404) {
      setBannerError("That application was not found. Refreshing your list.");
      void fetchApplications({
        nextView: view,
        nextStage: stageFilter,
        nextFollowUp: followUpOnly,
      });
      return {
        ok: false,
        formError: "Application no longer exists.",
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        formError: "Failed to save application. Please try again.",
      };
    }

    const body = (await response.json()) as {
      application: JobApplicationDetailDto;
    };
    const item = toListItem(body.application);

    if (!isEdit && view === "archived") {
      setView("active");
      setStageFilter("all");
      setFollowUpOnly(false);
      await fetchApplications({
        nextView: "active",
        nextStage: "all",
        nextFollowUp: false,
      });
    } else if (!isEdit) {
      setActiveForSummary((prev) => [item, ...prev]);
      await fetchApplications({
        nextView: view,
        nextStage: stageFilter,
        nextFollowUp: followUpOnly,
      });
    } else {
      await fetchApplications({
        nextView: view,
        nextStage: stageFilter,
        nextFollowUp: followUpOnly,
      });
    }

    return { ok: true };
  }

  async function handleArchiveToggle(app: JobApplicationListItemDto) {
    setBannerError(null);
    setPendingActionId(app.id);
    const endpoint =
      view === "archived"
        ? `/api/applications/${app.id}/unarchive`
        : `/api/applications/${app.id}/archive`;

    try {
      const response = await fetch(endpoint, { method: "POST" });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      if (response.status === 404) {
        setBannerError("Application not found. Refreshing list.");
      } else if (!response.ok) {
        setBannerError("Could not update archive status. Please try again.");
      }
      await fetchApplications({
        nextView: view,
        nextStage: stageFilter,
        nextFollowUp: followUpOnly,
      });
    } catch {
      setBannerError("Network error while updating archive status.");
    } finally {
      setPendingActionId(null);
    }
  }

  async function handleConfirmDelete(
    id: string
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    const response = await fetch(`/api/applications/${id}`, {
      method: "DELETE",
    });

    if (response.status === 401) {
      handleUnauthorized();
      return { ok: false, error: "Session expired." };
    }

    if (response.status === 404) {
      await fetchApplications({
        nextView: view,
        nextStage: stageFilter,
        nextFollowUp: followUpOnly,
      });
      return { ok: false, error: "Application not found." };
    }

    if (!response.ok) {
      return {
        ok: false,
        error: "Could not delete application. Please try again.",
      };
    }

    await fetchApplications({
      nextView: view,
      nextStage: stageFilter,
      nextFollowUp: followUpOnly,
    });
    return { ok: true };
  }

  async function handleSignOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await authClient.signOut();
    } finally {
      router.push("/sign-in");
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className={`text-base font-semibold tracking-tight text-slate-900 ${FOCUS_RING}`}
            >
              ApplyTrack
            </Link>
            <nav aria-label="Workspace" className="flex items-center gap-4">
              <Link
                href="/dashboard"
                aria-current="page"
                className={`flex h-14 items-center border-b-2 border-indigo-600 px-1 text-sm font-medium text-slate-900 ${FOCUS_RING}`}
              >
                Dashboard
              </Link>
              <Link
                href="/demo"
                className={`flex h-14 items-center border-b-2 border-transparent px-1 text-sm font-medium text-slate-600 hover:text-slate-900 ${FOCUS_RING}`}
              >
                Demo Sandbox
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span
              title={userName}
              className="hidden max-w-[200px] truncate text-sm text-slate-600 sm:inline"
            >
              Hi, {userName}
            </span>
            <button
              type="button"
              disabled={isSigningOut}
              onClick={handleSignOut}
              className={`rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 ${FOCUS_RING}`}
            >
              {isSigningOut ? "Signing out..." : "Sign Out"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <WelcomeEmailBanner
          initialStatus={initialWelcomeStatus}
          onUnauthorized={handleUnauthorized}
        />

        {bannerError && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              aria-label="Dismiss error"
              className={`rounded p-1 text-rose-700 hover:bg-rose-100 ${FOCUS_RING}`}
            >
              &times;
            </button>
          </div>
        )}

        <ApplicationsWorkspace
          activeApplicationsForSummary={activeForSummary}
          visibleApplications={visibleApplications}
          referenceDate={referenceDate}
          view={view}
          stageFilter={stageFilter}
          followUpOnly={followUpOnly}
          isLoadingList={isLoadingList}
          pendingActionId={pendingActionId}
          enableTxtBackup={true}
          onViewChange={handleViewChange}
          onStageChange={handleStageChange}
          onFollowUpOnlyChange={handleFollowUpOnlyChange}
          onClearFilters={handleClearFilters}
          onLoadDetail={handleLoadDetail}
          onSubmitApplication={handleSubmitApplication}
          onArchiveToggle={handleArchiveToggle}
          onConfirmDelete={handleConfirmDelete}
        />
      </main>
    </div>
  );
}
