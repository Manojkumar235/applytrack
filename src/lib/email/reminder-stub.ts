import "server-only";

export interface FollowUpReminderPayload {
  userId: string;
  applicationId: string;
  nextFollowUpDate: string;
}

export interface FollowUpReminderResult {
  delivered: false;
  reason: "DEFERRED_V2_NOOP";
}

export interface FollowUpReminderPort {
  sendFollowUpReminder(
    payload: FollowUpReminderPayload
  ): Promise<FollowUpReminderResult>;
}

/**
 * ADR-005 deferred v2 boundary: follow-up reminder emails are out of scope for v1.
 */
export class NoopFollowUpReminderPort implements FollowUpReminderPort {
  async sendFollowUpReminder(
    payload: FollowUpReminderPayload
  ): Promise<FollowUpReminderResult> {
    void payload;
    return {
      delivered: false,
      reason: "DEFERRED_V2_NOOP",
    };
  }
}
