import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  WELCOME_EMAIL_SUBJECT,
  buildWelcomeEmailContent,
  escapeHtml,
  extractSafeGreeting,
} from "../greeting";
import { NoopFollowUpReminderPort } from "../reminder-stub";
import {
  BrevoEmailSender,
  NoopEmailSender,
  createEmailSender,
} from "../sender";

describe("greeting sanitization & welcome email content", () => {
  it("extracts safe first-name greetings and escapes HTML entities", () => {
    expect(extractSafeGreeting("Aarav Sharma")).toBe("Aarav");
    expect(extractSafeGreeting("O'Connor")).toBe("O'Connor");
    expect(escapeHtml("O'Connor")).toBe("O&#39;Connor");

    const aaravContent = buildWelcomeEmailContent("Aarav Sharma");
    expect(aaravContent.subject).toBe(WELCOME_EMAIL_SUBJECT);
    expect(aaravContent.textContent).toContain("Hi Aarav,");
    expect(aaravContent.htmlContent).toContain("Hi Aarav,");

    const oconnorContent = buildWelcomeEmailContent("O'Connor");
    expect(oconnorContent.textContent).toContain("Hi O'Connor,");
    expect(oconnorContent.htmlContent).toContain("Hi O&#39;Connor,");
  });

  it("falls back to 'there' on adversarial or non-name inputs", () => {
    const adversarialInputs = [
      "evil.com",
      "https://phish.test",
      "Call 555-123-4567",
      "<b>Click</b>",
      "Dr. Priya",
      "Alex\r\nBcc:victim@test.com",
      "-Alex",
      "",
      "   ",
      "12345",
      "a".repeat(31),
    ];

    for (const input of adversarialInputs) {
      expect(extractSafeGreeting(input)).toBe("there");
      const content = buildWelcomeEmailContent(input);
      expect(content.textContent).toContain("Hi there,");
      expect(content.htmlContent).toContain("Hi there,");
    }
  });
});

describe("EmailSender adapters", () => {
  it("NoopEmailSender returns ok without network calls", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const sender = new NoopEmailSender();
      const result = await sender.sendWelcomeEmail({
        userId: "user-1",
        toEmail: "secret@example.com",
        userName: "Aarav Sharma",
      });

      expect(result).toEqual({ ok: true });
      expect(infoSpy).toHaveBeenCalledTimes(1);
      const logged = String(infoSpy.mock.calls[0]?.[0]);
      expect(logged).not.toContain("secret@example.com");
      expect(logged).not.toContain("Aarav");
    } finally {
      infoSpy.mockRestore();
    }
  });

  it("BrevoEmailSender sends static subject and omits recipient name", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify({ messageId: "msg-1" }), {
        status: 201,
      });
    });

    const sender = new BrevoEmailSender({
      apiKey: "test-brevo-key",
      senderEmail: "noreply@applytrack.test",
      senderName: "ApplyTrack",
      fetchImpl: fetchMock,
    });

    const result = await sender.sendWelcomeEmail({
      userId: "user-2",
      toEmail: "aarav@example.com",
      userName: "Aarav Sharma",
    });

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init?.method).toBe("POST");
    expect(init?.signal).toBeDefined();

    const parsedBody = JSON.parse(String(init?.body)) as {
      sender: { email: string; name: string };
      to: Array<Record<string, unknown>>;
      subject: string;
      textContent: string;
      htmlContent: string;
    };
    expect(parsedBody.sender).toEqual({
      email: "noreply@applytrack.test",
      name: "ApplyTrack",
    });
    expect(parsedBody.to).toEqual([{ email: "aarav@example.com" }]);
    expect(parsedBody.to[0]).not.toHaveProperty("name");
    expect(parsedBody.subject).toBe("Welcome to ApplyTrack");
    expect(parsedBody.textContent).toContain("Hi Aarav,");
  });

  it("classifies Brevo timeouts, HTTP errors, network errors, and missing config", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const timeoutSender = new BrevoEmailSender({
        apiKey: "k",
        senderEmail: "s@example.com",
        senderName: "ApplyTrack",
        fetchImpl: vi.fn(async () => {
          throw new DOMException("Timed out", "TimeoutError");
        }),
      });
      expect(
        await timeoutSender.sendWelcomeEmail({
          userId: "u1",
          toEmail: "u@example.com",
          userName: "Aarav",
        })
      ).toEqual({ ok: false, errorCode: "PROVIDER_TIMEOUT" });

      const quotaSender = new BrevoEmailSender({
        apiKey: "k",
        senderEmail: "s@example.com",
        senderName: "ApplyTrack",
        fetchImpl: vi.fn(async () => new Response("", { status: 429 })),
      });
      expect(
        await quotaSender.sendWelcomeEmail({
          userId: "u1",
          toEmail: "u@example.com",
          userName: "Aarav",
        })
      ).toEqual({ ok: false, errorCode: "PROVIDER_QUOTA", httpStatus: 429 });

      const serverErrSender = new BrevoEmailSender({
        apiKey: "k",
        senderEmail: "s@example.com",
        senderName: "ApplyTrack",
        fetchImpl: vi.fn(async () => new Response("", { status: 503 })),
      });
      expect(
        await serverErrSender.sendWelcomeEmail({
          userId: "u1",
          toEmail: "u@example.com",
          userName: "Aarav",
        })
      ).toEqual({ ok: false, errorCode: "PROVIDER_5XX", httpStatus: 503 });

      const badReqSender = new BrevoEmailSender({
        apiKey: "k",
        senderEmail: "s@example.com",
        senderName: "ApplyTrack",
        fetchImpl: vi.fn(async () => new Response("", { status: 400 })),
      });
      expect(
        await badReqSender.sendWelcomeEmail({
          userId: "u1",
          toEmail: "u@example.com",
          userName: "Aarav",
        })
      ).toEqual({ ok: false, errorCode: "PROVIDER_4XX", httpStatus: 400 });

      const netErrSender = new BrevoEmailSender({
        apiKey: "k",
        senderEmail: "s@example.com",
        senderName: "ApplyTrack",
        fetchImpl: vi.fn(async () => {
          throw new TypeError("fetch failed");
        }),
      });
      expect(
        await netErrSender.sendWelcomeEmail({
          userId: "u1",
          toEmail: "u@example.com",
          userName: "Aarav",
        })
      ).toEqual({ ok: false, errorCode: "PROVIDER_NETWORK_ERROR" });

      const unconfiguredFetch = vi.fn();
      const missingCfgSender = new BrevoEmailSender({
        apiKey: "",
        senderEmail: "s@example.com",
        senderName: "ApplyTrack",
        fetchImpl: unconfiguredFetch,
      });
      expect(
        await missingCfgSender.sendWelcomeEmail({
          userId: "u1",
          toEmail: "u@example.com",
          userName: "Aarav",
        })
      ).toEqual({ ok: false, errorCode: "EMAIL_CONFIG_ERROR" });
      expect(unconfiguredFetch).not.toHaveBeenCalled();

      const invalidModeSender = createEmailSender({
        NODE_ENV: "production",
        EMAIL_MODE: "smtp",
      } as unknown as NodeJS.ProcessEnv);
      expect(
        await invalidModeSender.sendWelcomeEmail({
          userId: "u1",
          toEmail: "u@example.com",
          userName: "Aarav",
        })
      ).toEqual({ ok: false, errorCode: "EMAIL_CONFIG_ERROR" });
    } finally {
      warnSpy.mockRestore();
      errSpy.mockRestore();
    }
  });
});

describe("NoopFollowUpReminderPort", () => {
  it("returns deferred v2 no-op response", async () => {
    const port = new NoopFollowUpReminderPort();
    const result = await port.sendFollowUpReminder({
      userId: "u1",
      applicationId: "app-1",
      nextFollowUpDate: "2026-01-20",
    });

    expect(result).toEqual({
      delivered: false,
      reason: "DEFERRED_V2_NOOP",
    });
  });
});
