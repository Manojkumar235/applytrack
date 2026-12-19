"use client";

import { useEffect, useRef, useState } from "react";
import {
  buildApplicationTxtBackup,
  buildBackupFilename,
  triggerTxtDownload,
} from "@/lib/applications/txt-backup";
import type {
  JobApplicationDetailDto,
  JobApplicationListItemDto,
} from "@/lib/applications/types";

interface DeleteApplicationModalProps {
  application: JobApplicationListItemDto | JobApplicationDetailDto;
  enableTxtBackup: boolean;
  referenceDate: string;
  onLoadDetail?: (id: string) => Promise<JobApplicationDetailDto | null>;
  onConfirmDelete: (
    id: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onClose: () => void;
}

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

export function DeleteApplicationModal({
  application,
  enableTxtBackup,
  referenceDate,
  onLoadDetail,
  onConfirmDelete,
  onClose,
}: DeleteApplicationModalProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const [downloadBackup, setDownloadBackup] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    cancelButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDeleting, onClose]);

  async function handleConfirm() {
    if (isDeleting) return;
    setError(null);
    setIsDeleting(true);

    try {
      if (enableTxtBackup && downloadBackup) {
        let detail: JobApplicationDetailDto | null = null;
        if ("remarks" in application) {
          detail = application;
        } else if (onLoadDetail) {
          try {
            detail = await onLoadDetail(application.id);
          } catch {
            detail = null;
          }
        }

        if (!detail) {
          setError("Couldn't load remarks for backup. Delete was cancelled.");
          setIsDeleting(false);
          return;
        }

        const txtContent = buildApplicationTxtBackup(detail);
        const filename = buildBackupFilename(detail.company, referenceDate);
        triggerTxtDownload(txtContent, filename);
      }

      const result = await onConfirmDelete(application.id);
      if (!result.ok) {
        setError(result.error);
        setIsDeleting(false);
        return;
      }

      onClose();
    } catch {
      setError("Could not delete this application. Please try again.");
      setIsDeleting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/40"
        aria-hidden="true"
        onClick={() => {
          if (!isDeleting) onClose();
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
        className="relative z-10 w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h2
          id="delete-modal-title"
          className="text-lg font-semibold text-slate-900"
        >
          Delete application permanently?
        </h2>

        <p className="mt-2 text-sm text-slate-600">
          This will permanently remove{" "}
          <span className="font-medium text-slate-900">
            {application.company} — {application.role}
          </span>{" "}
          and its interview remarks. This action cannot be undone.
        </p>

        {enableTxtBackup && (
          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3">
            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={downloadBackup}
                onChange={(e) => setDownloadBackup(e.target.checked)}
                disabled={isDeleting}
                className={`mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 ${FOCUS_RING}`}
              />
              <span>Download a plain-text (.txt) backup copy before deleting</span>
            </label>
            <p className="mt-2 text-xs text-slate-500">
              Note: On a shared computer, remember to delete the downloaded .txt
              file from your Downloads folder.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className={`rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 ${FOCUS_RING}`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={handleConfirm}
            className={`rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 ${FOCUS_RING}`}
          >
            {isDeleting ? "Deleting..." : "Delete permanently"}
          </button>
        </div>
      </div>
    </div>
  );
}
