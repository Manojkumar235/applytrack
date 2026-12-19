import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

export const applicationStageEnum = pgEnum("application_stage", [
  "applied",
  "screening",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
]);

export const welcomeEmailDeliveryStatusEnum = pgEnum(
  "welcome_email_delivery_status",
  ["pending", "sent", "failed"]
);

export const jobApplications = pgTable(
  "job_applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    company: text("company").notNull(),
    role: text("role").notNull(),
    source: text("source"),
    stage: applicationStageEnum("stage").notNull().default("applied"),
    appliedDate: date("applied_date").notNull(),
    resumeLabel: text("resume_label"),
    resumeUrl: text("resume_url"),
    nextFollowUpDate: date("next_follow_up_date"),
    remarks: text("remarks").notNull().default(""),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "job_applications_company_check",
      sql`char_length(btrim(${table.company})) BETWEEN 1 AND 200`
    ),
    check(
      "job_applications_role_check",
      sql`char_length(btrim(${table.role})) BETWEEN 1 AND 200`
    ),
    check(
      "job_applications_source_check",
      sql`${table.source} IS NULL OR char_length(btrim(${table.source})) BETWEEN 1 AND 200`
    ),
    check(
      "job_applications_resume_label_check",
      sql`${table.resumeLabel} IS NULL OR char_length(btrim(${table.resumeLabel})) BETWEEN 1 AND 120`
    ),
    check(
      "job_applications_resume_url_check",
      sql`${table.resumeUrl} IS NULL OR (char_length(${table.resumeUrl}) BETWEEN 1 AND 2048 AND ${table.resumeUrl} ~* '^https?://[^[:space:]]+$')`
    ),
    check(
      "job_applications_remarks_check",
      sql`char_length(${table.remarks}) <= 10000`
    ),
    index("job_applications_user_id_id_idx").on(table.userId, table.id),
    index("job_applications_active_list_idx")
      .on(table.userId, table.updatedAt.desc())
      .where(sql`${table.archivedAt} IS NULL`),
    index("job_applications_archived_list_idx")
      .on(table.userId, table.archivedAt.desc())
      .where(sql`${table.archivedAt} IS NOT NULL`),
    index("job_applications_follow_up_idx")
      .on(table.userId, table.nextFollowUpDate.asc())
      .where(
        sql`${table.archivedAt} IS NULL AND ${table.nextFollowUpDate} IS NOT NULL`
      ),
  ]
);

export const welcomeEmailStatus = pgTable(
  "welcome_email_status",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    status: welcomeEmailDeliveryStatusEnum("status")
      .notNull()
      .default("pending"),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    dailyAttemptDate: date("daily_attempt_date")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date`),
    dailyAttemptCount: smallint("daily_attempt_count").notNull().default(0),
    lastErrorCode: text("last_error_code"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "welcome_email_status_daily_count_check",
      sql`${table.dailyAttemptCount} BETWEEN 0 AND 3`
    ),
    check(
      "welcome_email_status_error_code_check",
      sql`${table.lastErrorCode} IS NULL OR (char_length(${table.lastErrorCode}) <= 64 AND ${table.lastErrorCode} ~ '^[A-Z0-9_]+$')`
    ),
  ]
);

export const emailDailyQuota = pgTable(
  "email_daily_quota",
  {
    quotaDate: date("quota_date").primaryKey(),
    sendCount: integer("send_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "email_daily_quota_send_count_check",
      sql`${table.sendCount} BETWEEN 0 AND 200`
    ),
  ]
);
