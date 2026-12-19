import { DISALLOWED_NAME_CHAR_REGEX } from "@/lib/auth/validation";

export const WELCOME_EMAIL_SUBJECT = "Welcome to ApplyTrack";

const SAFE_GREETING_TOKEN_REGEX = /^\p{L}[\p{L}'-]{0,29}$/u;
const UNSAFE_GREETING_HINT_REGEX = /[<>/@:\\]/;
const DIGIT_REGEX = /\d/;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function extractSafeGreeting(rawName: string): string {
  const trimmed = rawName.trim();
  if (
    !trimmed ||
    DIGIT_REGEX.test(trimmed) ||
    UNSAFE_GREETING_HINT_REGEX.test(trimmed) ||
    DISALLOWED_NAME_CHAR_REGEX.test(trimmed)
  ) {
    return "there";
  }

  const firstToken = trimmed.split(/\s+/)[0] ?? "";
  if (!SAFE_GREETING_TOKEN_REGEX.test(firstToken)) {
    return "there";
  }

  return firstToken;
}

export function buildWelcomeEmailContent(rawName: string): {
  subject: string;
  greeting: string;
  textContent: string;
  htmlContent: string;
} {
  const greeting = extractSafeGreeting(rawName);
  const safeHtmlGreeting = escapeHtml(greeting);

  const textContent = [
    `Hi ${greeting},`,
    "",
    "Welcome to ApplyTrack! Your account is ready.",
    "You can now track every job application, stage, and follow-up date from your dashboard.",
    "",
    "— The ApplyTrack Team",
  ].join("\n");

  const htmlContent = [
    "<!doctype html>",
    '<html lang="en">',
    "<body>",
    `<p>Hi ${safeHtmlGreeting},</p>`,
    "<p>Welcome to ApplyTrack! Your account is ready.</p>",
    "<p>You can now track every job application, stage, and follow-up date from your dashboard.</p>",
    "<p>— The ApplyTrack Team</p>",
    "</body>",
    "</html>",
  ].join("");

  return {
    subject: WELCOME_EMAIL_SUBJECT,
    greeting,
    textContent,
    htmlContent,
  };
}
