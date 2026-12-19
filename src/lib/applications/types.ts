export const APPLICATION_STAGES = [
  "applied",
  "screening",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
] as const;

export type ApplicationStage = (typeof APPLICATION_STAGES)[number];

export type FollowUpStatus = "overdue" | "due_today" | "upcoming" | "none";

export interface JobApplicationListItemDto {
  id: string;
  company: string;
  role: string;
  source: string | null;
  stage: ApplicationStage;
  appliedDate: string; // YYYY-MM-DD
  resumeLabel: string | null;
  resumeUrl: string | null;
  nextFollowUpDate: string | null; // YYYY-MM-DD | null
  hasRemarks: boolean;
  archivedAt: string | null; // ISO-8601 | null
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export interface JobApplicationDetailDto extends JobApplicationListItemDto {
  remarks: string;
}

export interface ListApplicationsOptions {
  archived?: boolean;
  stage?: ApplicationStage;
  followUpOnly?: boolean;
  referenceDate?: string; // YYYY-MM-DD
}
