import "server-only";

import {
  and,
  asc,
  desc,
  eq,
  isNotNull,
  isNull,
  lte,
  sql,
  type SQL,
} from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { jobApplications } from "@/db/schema";
import { getUtcDateString } from "./follow-up";
import type {
  JobApplicationDetailDto,
  JobApplicationListItemDto,
  ListApplicationsOptions,
} from "./types";
import {
  createApplicationSchema,
  isValidUuid,
  updateApplicationSchema,
} from "./validation";

export interface DalDeps {
  db?: Database;
  now?: () => Date;
}

type JobApplicationRow = typeof jobApplications.$inferSelect;

interface ListSelectRow {
  id: string;
  company: string;
  role: string;
  source: string | null;
  stage: JobApplicationListItemDto["stage"];
  appliedDate: string;
  resumeLabel: string | null;
  resumeUrl: string | null;
  nextFollowUpDate: string | null;
  hasRemarks: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function toListItemDto(row: ListSelectRow): JobApplicationListItemDto {
  return {
    id: row.id,
    company: row.company,
    role: row.role,
    source: row.source,
    stage: row.stage,
    appliedDate: row.appliedDate,
    resumeLabel: row.resumeLabel,
    resumeUrl: row.resumeUrl,
    nextFollowUpDate: row.nextFollowUpDate,
    hasRemarks: Boolean(row.hasRemarks),
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toDetailDto(row: JobApplicationRow): JobApplicationDetailDto {
  return {
    id: row.id,
    company: row.company,
    role: row.role,
    source: row.source,
    stage: row.stage,
    appliedDate: row.appliedDate,
    resumeLabel: row.resumeLabel,
    resumeUrl: row.resumeUrl,
    nextFollowUpDate: row.nextFollowUpDate,
    hasRemarks: row.remarks.length > 0,
    remarks: row.remarks,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listApplicationsForUser(
  userId: string,
  options?: ListApplicationsOptions,
  deps?: DalDeps
): Promise<JobApplicationListItemDto[]> {
  const db = deps?.db ?? getDb();
  const now = (deps?.now ?? (() => new Date()))();
  const isArchived = options?.archived === true;
  const followUpOnly = !isArchived && options?.followUpOnly === true;
  const referenceDate = options?.referenceDate ?? getUtcDateString(now);

  const conditions: SQL[] = [eq(jobApplications.userId, userId)];

  if (isArchived) {
    conditions.push(isNotNull(jobApplications.archivedAt));
  } else {
    conditions.push(isNull(jobApplications.archivedAt));
    if (followUpOnly) {
      conditions.push(isNotNull(jobApplications.nextFollowUpDate));
      conditions.push(lte(jobApplications.nextFollowUpDate, referenceDate));
    }
  }

  if (options?.stage) {
    conditions.push(eq(jobApplications.stage, options.stage));
  }

  const orderByClauses = isArchived
    ? [desc(jobApplications.archivedAt), desc(jobApplications.id)]
    : followUpOnly
      ? [asc(jobApplications.nextFollowUpDate), desc(jobApplications.updatedAt)]
      : [desc(jobApplications.updatedAt), desc(jobApplications.id)];

  const rows = await db
    .select({
      id: jobApplications.id,
      company: jobApplications.company,
      role: jobApplications.role,
      source: jobApplications.source,
      stage: jobApplications.stage,
      appliedDate: jobApplications.appliedDate,
      resumeLabel: jobApplications.resumeLabel,
      resumeUrl: jobApplications.resumeUrl,
      nextFollowUpDate: jobApplications.nextFollowUpDate,
      hasRemarks: sql<boolean>`${jobApplications.remarks} <> ''`,
      archivedAt: jobApplications.archivedAt,
      createdAt: jobApplications.createdAt,
      updatedAt: jobApplications.updatedAt,
    })
    .from(jobApplications)
    .where(and(...conditions))
    .orderBy(...orderByClauses);

  return rows.map(toListItemDto);
}

export async function getApplicationByIdForUser(
  userId: string,
  id: string,
  deps?: DalDeps
): Promise<JobApplicationDetailDto | null> {
  if (!isValidUuid(id)) {
    return null;
  }

  const db = deps?.db ?? getDb();
  const [row] = await db
    .select()
    .from(jobApplications)
    .where(and(eq(jobApplications.userId, userId), eq(jobApplications.id, id)))
    .limit(1);

  return row ? toDetailDto(row) : null;
}

export async function createApplicationForUser(
  userId: string,
  input: unknown,
  deps?: DalDeps
): Promise<JobApplicationDetailDto> {
  const validated = createApplicationSchema.parse(input);
  const db = deps?.db ?? getDb();
  const now = (deps?.now ?? (() => new Date()))();

  const [created] = await db
    .insert(jobApplications)
    .values({
      userId,
      company: validated.company,
      role: validated.role,
      source: validated.source,
      stage: validated.stage,
      appliedDate: validated.appliedDate,
      resumeLabel: validated.resumeLabel,
      resumeUrl: validated.resumeUrl,
      nextFollowUpDate: validated.nextFollowUpDate,
      remarks: validated.remarks,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return toDetailDto(created);
}

export async function updateApplicationForUser(
  userId: string,
  id: string,
  input: unknown,
  deps?: DalDeps
): Promise<JobApplicationDetailDto | null> {
  if (!isValidUuid(id)) {
    return null;
  }

  const validated = updateApplicationSchema.parse(input);
  const db = deps?.db ?? getDb();
  const now = (deps?.now ?? (() => new Date()))();

  const updatePayload: Partial<typeof jobApplications.$inferInsert> & {
    updatedAt: Date;
  } = {
    updatedAt: now,
  };

  if (validated.company !== undefined) {
    updatePayload.company = validated.company;
  }
  if (validated.role !== undefined) {
    updatePayload.role = validated.role;
  }
  if (validated.source !== undefined) {
    updatePayload.source = validated.source;
  }
  if (validated.stage !== undefined) {
    updatePayload.stage = validated.stage;
  }
  if (validated.appliedDate !== undefined) {
    updatePayload.appliedDate = validated.appliedDate;
  }
  if (validated.resumeLabel !== undefined) {
    updatePayload.resumeLabel = validated.resumeLabel;
  }
  if (validated.resumeUrl !== undefined) {
    updatePayload.resumeUrl = validated.resumeUrl;
  }
  if (validated.nextFollowUpDate !== undefined) {
    updatePayload.nextFollowUpDate = validated.nextFollowUpDate;
  }
  if (validated.remarks !== undefined) {
    updatePayload.remarks = validated.remarks;
  }

  const [updated] = await db
    .update(jobApplications)
    .set(updatePayload)
    .where(and(eq(jobApplications.userId, userId), eq(jobApplications.id, id)))
    .returning();

  return updated ? toDetailDto(updated) : null;
}

export async function archiveApplicationForUser(
  userId: string,
  id: string,
  deps?: DalDeps
): Promise<JobApplicationDetailDto | null> {
  if (!isValidUuid(id)) {
    return null;
  }

  const db = deps?.db ?? getDb();
  const now = (deps?.now ?? (() => new Date()))();

  const [updated] = await db
    .update(jobApplications)
    .set({
      archivedAt: now,
      updatedAt: now,
    })
    .where(and(eq(jobApplications.userId, userId), eq(jobApplications.id, id)))
    .returning();

  return updated ? toDetailDto(updated) : null;
}

export async function unarchiveApplicationForUser(
  userId: string,
  id: string,
  deps?: DalDeps
): Promise<JobApplicationDetailDto | null> {
  if (!isValidUuid(id)) {
    return null;
  }

  const db = deps?.db ?? getDb();
  const now = (deps?.now ?? (() => new Date()))();

  const [updated] = await db
    .update(jobApplications)
    .set({
      archivedAt: null,
      updatedAt: now,
    })
    .where(and(eq(jobApplications.userId, userId), eq(jobApplications.id, id)))
    .returning();

  return updated ? toDetailDto(updated) : null;
}

export async function deleteApplicationForUser(
  userId: string,
  id: string,
  deps?: DalDeps
): Promise<boolean> {
  if (!isValidUuid(id)) {
    return false;
  }

  const db = deps?.db ?? getDb();
  const deleted = await db
    .delete(jobApplications)
    .where(and(eq(jobApplications.userId, userId), eq(jobApplications.id, id)))
    .returning({ id: jobApplications.id });

  return deleted.length > 0;
}
