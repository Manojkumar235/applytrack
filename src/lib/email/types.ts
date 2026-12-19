export type EmailMode = "noop" | "brevo";

export type WelcomeEmailDeliveryStatus = "pending" | "sent" | "failed";

export type WelcomeEmailErrorCode =
  | "GLOBAL_CAP_REACHED"
  | "PROVIDER_TIMEOUT"
  | "PROVIDER_5XX"
  | "PROVIDER_4XX"
  | "PROVIDER_QUOTA"
  | "PROVIDER_NETWORK_ERROR"
  | "EMAIL_CONFIG_ERROR"
  | "UNKNOWN_EMAIL_ERROR";

export interface WelcomeEmailStatusDto {
  status: WelcomeEmailDeliveryStatus;
  lastAttemptAt: string | null;
  sentAt: string | null;
  canResend: boolean;
  retryAfterSeconds: number;
  dailyRemaining: number;
}

export interface WelcomeEmailSendInput {
  toEmail: string;
  userName: string;
  userId: string;
}

export type EmailSendResult =
  | { ok: true }
  | {
      ok: false;
      errorCode: WelcomeEmailErrorCode;
      httpStatus?: number;
    };

export interface EmailSender {
  sendWelcomeEmail(input: WelcomeEmailSendInput): Promise<EmailSendResult>;
}
