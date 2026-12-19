import { z } from "zod";
import { APPLICATION_STAGES } from "./types";

export const COMPANY_MAX_LENGTH = 200;
export const ROLE_MAX_LENGTH = 200;
export const SOURCE_MAX_LENGTH = 200;
export const RESUME_LABEL_MAX_LENGTH = 120;
export const RESUME_URL_MAX_LENGTH = 2048;
export const REMARKS_MAX_LENGTH = 10000;

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const SINGLE_LINE_CONTROL_REGEX = /[\r\n\u0000\p{Cc}\p{Cs}\u2028\u2029]/u;
const URL_CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const HTTP_SCHEME_PREFIX_REGEX = /^(https?):\/\//i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function isValidCalendarDate(value: string): boolean {
  if (!CALENDAR_DATE_REGEX.test(value)) {
    return false;
  }

  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Pure syntactic URL guard (zero network I/O) suitable for both backend
 * validation and client-side `<a href>` safety checks.
 */
export function isSafeExternalUrl(raw: string): boolean {
  if (typeof raw !== "string") {
    return false;
  }
  if (raw.length === 0 || raw.length > RESUME_URL_MAX_LENGTH) {
    return false;
  }
  if (URL_CONTROL_CHAR_REGEX.test(raw) || /\s/.test(raw)) {
    return false;
  }
  if (!HTTP_SCHEME_PREFIX_REGEX.test(raw)) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }
  if (parsed.username !== "" || parsed.password !== "") {
    return false;
  }
  if (!parsed.hostname) {
    return false;
  }

  return true;
}

export const applicationStageSchema = z.enum(APPLICATION_STAGES);

function requiredSingleLineText(label: string, maxLength: number) {
  return z
    .string()
    .refine(
      (value) => !SINGLE_LINE_CONTROL_REGEX.test(value),
      `${label} contains disallowed control characters.`
    )
    .transform((value) => value.trim())
    .pipe(
      z
        .string()
        .min(1, `${label} is required.`)
        .max(maxLength, `${label} must be at most ${maxLength} characters.`)
    );
}

function optionalNullableSingleLineText(label: string, maxLength: number) {
  return z
    .union([z.string(), z.null()])
    .optional()
    .superRefine((value, ctx) => {
      if (typeof value !== "string") return;
      if (SINGLE_LINE_CONTROL_REGEX.test(value)) {
        ctx.addIssue({
          code: "custom",
          message: `${label} contains disallowed control characters.`,
        });
        return;
      }
      if (value.trim().length > maxLength) {
        ctx.addIssue({
          code: "custom",
          message: `${label} must be at most ${maxLength} characters.`,
        });
      }
    })
    .transform((value): string | null | undefined => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      const trimmed = value.trim();
      return trimmed.length === 0 ? null : trimmed;
    });
}

function optionalNullableResumeUrl() {
  return z
    .union([z.string(), z.null()])
    .optional()
    .superRefine((value, ctx) => {
      if (typeof value !== "string") return;
      if (SINGLE_LINE_CONTROL_REGEX.test(value)) {
        ctx.addIssue({
          code: "custom",
          message: "Resume URL contains disallowed control characters.",
        });
        return;
      }
      const trimmed = value.trim();
      if (trimmed.length === 0) return;
      if (!isSafeExternalUrl(trimmed)) {
        ctx.addIssue({
          code: "custom",
          message:
            "Resume URL must be a valid http:// or https:// URL without spaces or embedded credentials.",
        });
      }
    })
    .transform((value): string | null | undefined => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      const trimmed = value.trim();
      return trimmed.length === 0 ? null : trimmed;
    });
}

const requiredCalendarDateSchema = z
  .string()
  .trim()
  .refine(
    isValidCalendarDate,
    "Date must be a valid calendar date in YYYY-MM-DD format."
  );

function optionalNullableCalendarDate() {
  return z
    .union([z.string(), z.null()])
    .optional()
    .superRefine((value, ctx) => {
      if (typeof value !== "string") return;
      if (SINGLE_LINE_CONTROL_REGEX.test(value)) {
        ctx.addIssue({
          code: "custom",
          message: "Follow-up date contains disallowed control characters.",
        });
        return;
      }
      const trimmed = value.trim();
      if (trimmed.length === 0) return;
      if (!isValidCalendarDate(trimmed)) {
        ctx.addIssue({
          code: "custom",
          message:
            "Follow-up date must be a valid calendar date in YYYY-MM-DD format.",
        });
      }
    })
    .transform((value): string | null | undefined => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      const trimmed = value.trim();
      return trimmed.length === 0 ? null : trimmed;
    });
}

export const remarksSchema = z
  .string()
  .refine(
    (value) => !value.includes("\u0000"),
    "Remarks cannot contain NUL bytes."
  )
  .max(
    REMARKS_MAX_LENGTH,
    `Remarks must be at most ${REMARKS_MAX_LENGTH} characters.`
  );

export const createApplicationSchema = z.object({
  company: requiredSingleLineText("Company", COMPANY_MAX_LENGTH),
  role: requiredSingleLineText("Role", ROLE_MAX_LENGTH),
  source: optionalNullableSingleLineText("Source", SOURCE_MAX_LENGTH).transform(
    (value) => value ?? null
  ),
  stage: applicationStageSchema.optional().default("applied"),
  appliedDate: requiredCalendarDateSchema,
  resumeLabel: optionalNullableSingleLineText(
    "Resume label",
    RESUME_LABEL_MAX_LENGTH
  ).transform((value) => value ?? null),
  resumeUrl: optionalNullableResumeUrl().transform((value) => value ?? null),
  nextFollowUpDate: optionalNullableCalendarDate().transform(
    (value) => value ?? null
  ),
  remarks: remarksSchema.optional().default(""),
});

export const updateApplicationSchema = z
  .object({
    company: requiredSingleLineText("Company", COMPANY_MAX_LENGTH).optional(),
    role: requiredSingleLineText("Role", ROLE_MAX_LENGTH).optional(),
    source: optionalNullableSingleLineText("Source", SOURCE_MAX_LENGTH),
    stage: applicationStageSchema.optional(),
    appliedDate: requiredCalendarDateSchema.optional(),
    resumeLabel: optionalNullableSingleLineText(
      "Resume label",
      RESUME_LABEL_MAX_LENGTH
    ),
    resumeUrl: optionalNullableResumeUrl(),
    nextFollowUpDate: optionalNullableCalendarDate(),
    remarks: remarksSchema.optional(),
  })
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    "At least one field must be provided for update."
  );

export const listApplicationsQuerySchema = z.object({
  archived: z.enum(["true", "false"]).optional(),
  stage: applicationStageSchema.optional(),
  followUp: z.literal("due").optional(),
  today: requiredCalendarDateSchema.optional(),
});

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
