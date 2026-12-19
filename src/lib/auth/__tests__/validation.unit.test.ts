import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { resolveAuthEnvConfig } from "../server";
import {
  DISALLOWED_NAME_CHAR_REGEX,
  MAX_NAME_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
  passwordSchema,
  signupNameSchema,
} from "../validation";

describe("auth validation schemas", () => {
  it("validates and trims valid signup display names", () => {
    expect(signupNameSchema.parse("Aarav Sharma")).toBe("Aarav Sharma");
    expect(signupNameSchema.parse("  O'Connor  ")).toBe("O'Connor");
    expect(signupNameSchema.parse("A".repeat(MIN_NAME_LENGTH))).toBe("A");
    expect(signupNameSchema.parse("A".repeat(MAX_NAME_LENGTH))).toBe(
      "A".repeat(MAX_NAME_LENGTH)
    );
  });

  it("rejects blank, oversized, control, and BiDi characters in signup name", () => {
    const invalidNames = [
      "",
      "   ",
      "A".repeat(MAX_NAME_LENGTH + 1),
      "\rAarav",
      "Aarav\n",
      "  Aarav\n  ",
      "Aarav\r\nBcc: victim@example.com",
      "Aarav\x00",
      "Aarav\tSharma",
      "Aarav\u2028Sharma",
      "Aarav\u2029Sharma",
      "Aarav\u202ESharma",
      "Aarav\u200ESharma",
      "Aarav\u061CSharma",
      "Aarav\u2066Sharma",
    ];

    for (const candidate of invalidNames) {
      expect(signupNameSchema.safeParse(candidate).success).toBe(false);
    }

    expect(DISALLOWED_NAME_CHAR_REGEX.test("Aarav\n")).toBe(true);
    expect(DISALLOWED_NAME_CHAR_REGEX.test("Aarav Sharma")).toBe(false);
  });

  it("enforces password length boundaries (10..128)", () => {
    expect(passwordSchema.safeParse("a".repeat(MIN_PASSWORD_LENGTH - 1)).success).toBe(
      false
    );
    expect(passwordSchema.safeParse("a".repeat(MIN_PASSWORD_LENGTH)).success).toBe(
      true
    );
    expect(passwordSchema.safeParse("a".repeat(MAX_PASSWORD_LENGTH)).success).toBe(
      true
    );
    expect(passwordSchema.safeParse("a".repeat(MAX_PASSWORD_LENGTH + 1)).success).toBe(
      false
    );
  });
});

describe("resolveAuthEnvConfig", () => {
  const validSecret = "a".repeat(32);

  it("requires a >= 32 byte BETTER_AUTH_SECRET", () => {
    expect(() =>
      resolveAuthEnvConfig({
        NODE_ENV: "development",
        BETTER_AUTH_SECRET: "short",
      } as unknown as NodeJS.ProcessEnv)
    ).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("rejects wildcard origins and resolves exact origins only", () => {
    expect(() =>
      resolveAuthEnvConfig({
        NODE_ENV: "production",
        BETTER_AUTH_SECRET: validSecret,
        BETTER_AUTH_URL: "https://*.vercel.app",
      } as unknown as NodeJS.ProcessEnv)
    ).toThrow(/wildcard/i);

    const previewConfig = resolveAuthEnvConfig({
      NODE_ENV: "production",
      BETTER_AUTH_SECRET: validSecret,
      VERCEL_ENV: "preview",
      VERCEL_URL: "applytrack-git-feature-demo.vercel.app",
    } as unknown as NodeJS.ProcessEnv);

    expect(previewConfig.baseURL).toBe(
      "https://applytrack-git-feature-demo.vercel.app"
    );
    expect(previewConfig.trustedOrigins).toEqual([
      "https://applytrack-git-feature-demo.vercel.app",
    ]);
    expect(
      previewConfig.trustedOrigins.some((origin) => origin.includes("*"))
    ).toBe(false);
  });
});
