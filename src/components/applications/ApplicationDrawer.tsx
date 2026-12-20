"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
  APPLICATION_STAGES,
  type ApplicationStage,
  type JobApplicationDetailDto,
  type JobApplicationListItemDto,
} from "@/lib/applications/types";
import {
  COMPANY_MAX_LENGTH,
  REMARKS_MAX_LENGTH,
  RESUME_LABEL_MAX_LENGTH,
  RESUME_URL_MAX_LENGTH,
  ROLE_MAX_LENGTH,
  SOURCE_MAX_LENGTH,
  createApplicationSchema,
  updateApplicationSchema,
  type CreateApplicationInput,
  type UpdateApplicationInput,
} from "@/lib/applications/validation";
import { getStageLabel } from "./StageBadge";
import { useDialogFocusTrap } from "./useDialogFocusTrap";

export type DrawerSubmitResult =
  | { ok: true }
  | {
      ok: false;
      formError?: string;
      fieldErrors?: Record<string, string[] | undefined>;
    };

interface ApplicationDrawerProps {
  mode: "create" | "edit";
  initialItem?: JobApplicationListItemDto | JobApplicationDetailDto;
  defaultAppliedDate: string;
  onLoadDetail?: (id: string) => Promise<JobApplicationDetailDto | null>;
  onSubmit: (
    payload: CreateApplicationInput | UpdateApplicationInput,
    editId?: string
  ) => Promise<DrawerSubmitResult>;
  onRequestDelete?: (item: JobApplicationListItemDto) => void;
  onClose: () => void;
}

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

const INPUT_CLASS =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 disabled:bg-slate-50 disabled:text-slate-500";

export function ApplicationDrawer({
  mode,
  initialItem,
  defaultAppliedDate,
  onLoadDetail,
  onSubmit,
  onRequestDelete,
  onClose,
}: ApplicationDrawerProps) {
  const needsAsyncDetail =
    mode === "edit" && Boolean(initialItem) && Boolean(onLoadDetail);

  const [isLoadingDetail, setIsLoadingDetail] = useState(needsAsyncDetail);
  const [detailLoadError, setDetailLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [company, setCompany] = useState(initialItem?.company ?? "");
  const [role, setRole] = useState(initialItem?.role ?? "");
  const [stage, setStage] = useState<ApplicationStage>(
    initialItem?.stage ?? "applied"
  );
  const [appliedDate, setAppliedDate] = useState(
    initialItem?.appliedDate ?? defaultAppliedDate
  );
  const [source, setSource] = useState(initialItem?.source ?? "");
  const [nextFollowUpDate, setNextFollowUpDate] = useState(
    initialItem?.nextFollowUpDate ?? ""
  );
  const [resumeLabel, setResumeLabel] = useState(
    initialItem?.resumeLabel ?? ""
  );
  const [resumeUrl, setResumeUrl] = useState(initialItem?.resumeUrl ?? "");
  const [remarks, setRemarks] = useState(
    initialItem && "remarks" in initialItem ? initialItem.remarks : ""
  );

  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Record<string, string[] | undefined>
  >({});

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useDialogFocusTrap({
    isOpen: true,
    containerRef: dialogRef,
    initialFocusRef: closeButtonRef,
    onClose,
    disableEscapeClose: isSubmitting,
  });

  useEffect(() => {
    if (mode !== "edit" || !initialItem || !onLoadDetail) {
      return;
    }

    let cancelled = false;

    onLoadDetail(initialItem.id)
      .then((detail) => {
        if (cancelled) return;
        if (!detail) {
          setDetailLoadError("This application could not be found.");
          setIsLoadingDetail(false);
          return;
        }
        setCompany(detail.company);
        setRole(detail.role);
        setStage(detail.stage);
        setAppliedDate(detail.appliedDate);
        setSource(detail.source ?? "");
        setNextFollowUpDate(detail.nextFollowUpDate ?? "");
        setResumeLabel(detail.resumeLabel ?? "");
        setResumeUrl(detail.resumeUrl ?? "");
        setRemarks(detail.remarks);
        setIsLoadingDetail(false);
      })
      .catch(() => {
        if (cancelled) return;
        setDetailLoadError("Failed to load full application details.");
        setIsLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialItem, mode, onLoadDetail]);

  async function handleFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (isSubmitting || isLoadingDetail || detailLoadError) return;

    setFormError(null);
    setFieldErrors({});

    const rawPayload = {
      company,
      role,
      stage,
      appliedDate,
      source,
      nextFollowUpDate,
      resumeLabel,
      resumeUrl,
      remarks,
    };

    const parsed =
      mode === "create"
        ? createApplicationSchema.safeParse(rawPayload)
        : updateApplicationSchema.safeParse(rawPayload);

    if (!parsed.success) {
      const flattened = z.flattenError(parsed.error);
      setFieldErrors(flattened.fieldErrors);
      if (flattened.formErrors.length > 0) {
        setFormError(flattened.formErrors[0] ?? "Please check your inputs.");
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onSubmit(parsed.data, initialItem?.id);
      if (!result.ok) {
        setFormError(
          result.formError ?? "Could not save changes. Please review the form."
        );
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        setIsSubmitting(false);
        return;
      }
      onClose();
    } catch {
      setFormError("An unexpected error occurred while saving.");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40"
        aria-hidden="true"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      {/* Slide-over panel */}
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="application-drawer-title"
        className="relative z-50 flex h-full w-full flex-col border-l border-slate-200 bg-white shadow-xl sm:w-[480px]"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2
            id="application-drawer-title"
            className="text-lg font-semibold text-slate-900"
          >
            {mode === "create" ? "Add Application" : "Edit Application"}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => {
              if (!isSubmitting) onClose();
            }}
            aria-label="Close drawer"
            className={`rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 ${FOCUS_RING}`}
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form
          onSubmit={handleFormSubmit}
          className="flex flex-1 flex-col overflow-hidden"
          noValidate
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {detailLoadError && (
              <div
                role="alert"
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {detailLoadError}
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {formError}
              </div>
            )}

            {isLoadingDetail ? (
              <div className="space-y-4" aria-label="Loading application details">
                <div className="h-10 animate-pulse rounded-md bg-slate-100" />
                <div className="h-10 animate-pulse rounded-md bg-slate-100" />
                <div className="grid grid-cols-2 gap-3">
                  <div className="h-10 animate-pulse rounded-md bg-slate-100" />
                  <div className="h-10 animate-pulse rounded-md bg-slate-100" />
                </div>
                <div className="h-32 animate-pulse rounded-md bg-slate-100" />
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="app-company"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Company <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="app-company"
                    type="text"
                    required
                    maxLength={COMPANY_MAX_LENGTH}
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g., Northstar Cloud"
                    className={INPUT_CLASS}
                  />
                  {fieldErrors.company?.[0] && (
                    <p className="mt-1 text-xs text-rose-600">
                      {fieldErrors.company[0]}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="app-role"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Role <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="app-role"
                    type="text"
                    required
                    maxLength={ROLE_MAX_LENGTH}
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g., Senior Backend Engineer"
                    className={INPUT_CLASS}
                  />
                  {fieldErrors.role?.[0] && (
                    <p className="mt-1 text-xs text-rose-600">
                      {fieldErrors.role[0]}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="app-stage"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Stage <span className="text-rose-600">*</span>
                    </label>
                    <select
                      id="app-stage"
                      value={stage}
                      onChange={(e) =>
                        setStage(e.target.value as ApplicationStage)
                      }
                      className={INPUT_CLASS}
                    >
                      {APPLICATION_STAGES.map((option) => (
                        <option key={option} value={option}>
                          {getStageLabel(option)}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.stage?.[0] && (
                      <p className="mt-1 text-xs text-rose-600">
                        {fieldErrors.stage[0]}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="app-applied-date"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Applied Date <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="app-applied-date"
                      type="date"
                      required
                      value={appliedDate}
                      onChange={(e) => setAppliedDate(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                    {fieldErrors.appliedDate?.[0] && (
                      <p className="mt-1 text-xs text-rose-600">
                        {fieldErrors.appliedDate[0]}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="app-source"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Source
                    </label>
                    <input
                      id="app-source"
                      type="text"
                      maxLength={SOURCE_MAX_LENGTH}
                      value={source}
                      onChange={(e) => setSource(e.target.value)}
                      placeholder="e.g., Referral, LinkedIn"
                      className={INPUT_CLASS}
                    />
                    {fieldErrors.source?.[0] && (
                      <p className="mt-1 text-xs text-rose-600">
                        {fieldErrors.source[0]}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="app-follow-up-date"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Next Follow-Up Date
                    </label>
                    <input
                      id="app-follow-up-date"
                      type="date"
                      value={nextFollowUpDate}
                      onChange={(e) => setNextFollowUpDate(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                    {fieldErrors.nextFollowUpDate?.[0] && (
                      <p className="mt-1 text-xs text-rose-600">
                        {fieldErrors.nextFollowUpDate[0]}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="app-resume-label"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Resume Label
                  </label>
                  <input
                    id="app-resume-label"
                    type="text"
                    maxLength={RESUME_LABEL_MAX_LENGTH}
                    value={resumeLabel}
                    onChange={(e) => setResumeLabel(e.target.value)}
                    placeholder="e.g., Backend Resume v4"
                    className={INPUT_CLASS}
                  />
                  {fieldErrors.resumeLabel?.[0] && (
                    <p className="mt-1 text-xs text-rose-600">
                      {fieldErrors.resumeLabel[0]}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="app-resume-url"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Resume URL
                  </label>
                  <input
                    id="app-resume-url"
                    type="url"
                    maxLength={RESUME_URL_MAX_LENGTH}
                    value={resumeUrl}
                    onChange={(e) => setResumeUrl(e.target.value)}
                    placeholder="https://drive.example.com/resume.pdf"
                    className={INPUT_CLASS}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    External link only (http/https). No file uploads.
                  </p>
                  {fieldErrors.resumeUrl?.[0] && (
                    <p className="mt-1 text-xs text-rose-600">
                      {fieldErrors.resumeUrl[0]}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="app-remarks"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Remarks / Interview Notes
                    </label>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {remarks.length.toLocaleString()} / 10,000
                    </span>
                  </div>
                  <textarea
                    id="app-remarks"
                    rows={6}
                    maxLength={REMARKS_MAX_LENGTH}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Interview rounds, recruiter feedback, compensation notes..."
                    className={INPUT_CLASS}
                  />
                  {fieldErrors.remarks?.[0] && (
                    <p className="mt-1 text-xs text-rose-600">
                      {fieldErrors.remarks[0]}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
            <div>
              {mode === "edit" && initialItem && onRequestDelete && (
                <button
                  type="button"
                  disabled={isSubmitting || isLoadingDetail}
                  onClick={() => onRequestDelete(initialItem)}
                  className={`rounded-md px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 ${FOCUS_RING}`}
                >
                  Delete
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className={`rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 ${FOCUS_RING}`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  isSubmitting || isLoadingDetail || Boolean(detailLoadError)
                }
                className={`rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 ${FOCUS_RING}`}
              >
                {isSubmitting
                  ? "Saving..."
                  : mode === "create"
                    ? "Save Application"
                    : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
