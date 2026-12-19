import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;
export const MIN_NAME_LENGTH = 1;
export const MAX_NAME_LENGTH = 60;

/**
 * Rejects CR, LF, NUL, Unicode control characters (\p{Cc}),
 * surrogates (\p{Cs}), Unicode line/paragraph separators (\u2028, \u2029),
 * and BiDi format/override characters.
 */
export const DISALLOWED_NAME_CHAR_REGEX =
  /[\r\n\u0000\p{Cc}\p{Cs}\u2028\u2029\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;

export const signupNameSchema = z
  .string()
  .refine(
    (value) => !DISALLOWED_NAME_CHAR_REGEX.test(value),
    "Display name contains disallowed control or formatting characters."
  )
  .transform((value) => value.trim())
  .pipe(
    z
      .string()
      .min(
        MIN_NAME_LENGTH,
        `Display name must be at least ${MIN_NAME_LENGTH} character.`
      )
      .max(
        MAX_NAME_LENGTH,
        `Display name must be at most ${MAX_NAME_LENGTH} characters.`
      )
  );

export const emailSchema = z
  .string()
  .trim()
  .email("Please enter a valid email address.");

export const passwordSchema = z
  .string()
  .min(
    MIN_PASSWORD_LENGTH,
    `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
  )
  .max(
    MAX_PASSWORD_LENGTH,
    `Password must be at most ${MAX_PASSWORD_LENGTH} characters.`
  );

export const signUpSchema = z.object({
  name: signupNameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required.").max(MAX_PASSWORD_LENGTH),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
