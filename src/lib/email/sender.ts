import "server-only";

import { buildWelcomeEmailContent } from "./greeting";
import { logEmailEvent } from "./logger";
import type {
  EmailSendResult,
  EmailSender,
  WelcomeEmailSendInput,
} from "./types";

const BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";
const BREVO_TIMEOUT_MS = 3000;

export class NoopEmailSender implements EmailSender {
  async sendWelcomeEmail(
    input: WelcomeEmailSendInput
  ): Promise<EmailSendResult> {
    logEmailEvent("info", {
      event: "welcome_email.noop_sent",
      userId: input.userId,
      mode: "noop",
    });
    return { ok: true };
  }
}

class ConfigErrorEmailSender implements EmailSender {
  async sendWelcomeEmail(
    input: WelcomeEmailSendInput
  ): Promise<EmailSendResult> {
    logEmailEvent("warn", {
      event: "welcome_email.config_error",
      userId: input.userId,
      errorCode: "EMAIL_CONFIG_ERROR",
    });
    return { ok: false, errorCode: "EMAIL_CONFIG_ERROR" };
  }
}

export interface BrevoSenderConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
  fetchImpl?: typeof fetch;
}

export class BrevoEmailSender implements EmailSender {
  private readonly apiKey: string;
  private readonly senderEmail: string;
  private readonly senderName: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: BrevoSenderConfig) {
    this.apiKey = config.apiKey.trim();
    this.senderEmail = config.senderEmail.trim();
    this.senderName = config.senderName.trim();
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  async sendWelcomeEmail(
    input: WelcomeEmailSendInput
  ): Promise<EmailSendResult> {
    if (!this.apiKey || !this.senderEmail || !this.senderName) {
      logEmailEvent("warn", {
        event: "welcome_email.brevo_config_invalid",
        userId: input.userId,
        mode: "brevo",
        errorCode: "EMAIL_CONFIG_ERROR",
      });
      return { ok: false, errorCode: "EMAIL_CONFIG_ERROR" };
    }

    const content = buildWelcomeEmailContent(input.userName);

    try {
      const response = await this.fetchImpl(BREVO_SEND_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          "api-key": this.apiKey,
        },
        body: JSON.stringify({
          sender: {
            email: this.senderEmail,
            name: this.senderName,
          },
          to: [{ email: input.toEmail }],
          subject: content.subject,
          textContent: content.textContent,
          htmlContent: content.htmlContent,
        }),
        signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
      });

      if (response.ok) {
        logEmailEvent("info", {
          event: "welcome_email.brevo_sent",
          userId: input.userId,
          mode: "brevo",
          httpStatus: response.status,
        });
        return { ok: true };
      }

      const errorCode =
        response.status === 429
          ? "PROVIDER_QUOTA"
          : response.status >= 500
            ? "PROVIDER_5XX"
            : "PROVIDER_4XX";

      logEmailEvent("warn", {
        event: "welcome_email.brevo_http_error",
        userId: input.userId,
        mode: "brevo",
        errorCode,
        httpStatus: response.status,
      });

      return {
        ok: false,
        errorCode,
        httpStatus: response.status,
      };
    } catch (error) {
      const errorName =
        error && typeof error === "object" && "name" in error
          ? String((error as { name: unknown }).name)
          : "";

      const errorCode =
        errorName === "TimeoutError" || errorName === "AbortError"
          ? "PROVIDER_TIMEOUT"
          : error instanceof TypeError
            ? "PROVIDER_NETWORK_ERROR"
            : "UNKNOWN_EMAIL_ERROR";

      logEmailEvent("error", {
        event: "welcome_email.brevo_exception",
        userId: input.userId,
        mode: "brevo",
        errorCode,
      });

      return { ok: false, errorCode };
    }
  }
}

export function createEmailSender(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch
): EmailSender {
  const rawMode = env.EMAIL_MODE?.trim();

  if (!rawMode) {
    if (env.NODE_ENV === "production") {
      return new ConfigErrorEmailSender();
    }
    return new NoopEmailSender();
  }

  if (rawMode === "noop") {
    return new NoopEmailSender();
  }

  if (rawMode === "brevo") {
    return new BrevoEmailSender({
      apiKey: env.BREVO_API_KEY ?? "",
      senderEmail: env.BREVO_SENDER_EMAIL ?? "",
      senderName: env.BREVO_SENDER_NAME ?? "",
      fetchImpl,
    });
  }

  return new ConfigErrorEmailSender();
}
