CREATE TYPE "public"."application_stage" AS ENUM('applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."welcome_email_delivery_status" AS ENUM('pending', 'sent', 'failed');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_daily_quota" (
	"quota_date" date PRIMARY KEY NOT NULL,
	"send_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_daily_quota_send_count_check" CHECK ("email_daily_quota"."send_count" BETWEEN 0 AND 200)
);
--> statement-breakpoint
CREATE TABLE "job_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"company" text NOT NULL,
	"role" text NOT NULL,
	"source" text,
	"stage" "application_stage" DEFAULT 'applied' NOT NULL,
	"applied_date" date NOT NULL,
	"resume_label" text,
	"resume_url" text,
	"next_follow_up_date" date,
	"remarks" text DEFAULT '' NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_applications_company_check" CHECK (char_length(btrim("job_applications"."company")) BETWEEN 1 AND 200),
	CONSTRAINT "job_applications_role_check" CHECK (char_length(btrim("job_applications"."role")) BETWEEN 1 AND 200),
	CONSTRAINT "job_applications_source_check" CHECK ("job_applications"."source" IS NULL OR char_length(btrim("job_applications"."source")) BETWEEN 1 AND 200),
	CONSTRAINT "job_applications_resume_label_check" CHECK ("job_applications"."resume_label" IS NULL OR char_length(btrim("job_applications"."resume_label")) BETWEEN 1 AND 120),
	CONSTRAINT "job_applications_resume_url_check" CHECK ("job_applications"."resume_url" IS NULL OR (char_length("job_applications"."resume_url") BETWEEN 1 AND 2048 AND "job_applications"."resume_url" ~* '^https?://[^[:space:]]+$')),
	CONSTRAINT "job_applications_remarks_check" CHECK (char_length("job_applications"."remarks") <= 10000)
);
--> statement-breakpoint
CREATE TABLE "welcome_email_status" (
	"user_id" text PRIMARY KEY NOT NULL,
	"status" "welcome_email_delivery_status" DEFAULT 'pending' NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"daily_attempt_date" date DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date NOT NULL,
	"daily_attempt_count" smallint DEFAULT 0 NOT NULL,
	"last_error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "welcome_email_status_daily_count_check" CHECK ("welcome_email_status"."daily_attempt_count" BETWEEN 0 AND 3),
	CONSTRAINT "welcome_email_status_error_code_check" CHECK ("welcome_email_status"."last_error_code" IS NULL OR (char_length("welcome_email_status"."last_error_code") <= 64 AND "welcome_email_status"."last_error_code" ~ '^[A-Z0-9_]+$'))
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "welcome_email_status" ADD CONSTRAINT "welcome_email_status_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "job_applications_user_id_id_idx" ON "job_applications" USING btree ("user_id","id");--> statement-breakpoint
CREATE INDEX "job_applications_active_list_idx" ON "job_applications" USING btree ("user_id","updated_at" DESC NULLS LAST) WHERE "job_applications"."archived_at" IS NULL;--> statement-breakpoint
CREATE INDEX "job_applications_archived_list_idx" ON "job_applications" USING btree ("user_id","archived_at" DESC NULLS LAST) WHERE "job_applications"."archived_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "job_applications_follow_up_idx" ON "job_applications" USING btree ("user_id","next_follow_up_date") WHERE "job_applications"."archived_at" IS NULL AND "job_applications"."next_follow_up_date" IS NOT NULL;