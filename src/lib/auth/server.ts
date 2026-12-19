import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { getDb, type Database } from "@/db";
import { account, rateLimit, session, user, verification } from "@/db/schema";
import { logEmailEvent } from "@/lib/email/logger";
import { createEmailSender } from "@/lib/email/sender";
import type { EmailSender } from "@/lib/email/types";
import { sendInitialWelcomeEmail } from "@/lib/email/welcome-service";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  signupNameSchema,
} from "./validation";

const MIN_SECRET_BYTES = 32;

export interface ResolvedAuthEnvConfig {
  isProduction: boolean;
  secret: string;
  baseURL: string;
  trustedOrigins: string[];
}

function parseExactOriginUrl(rawUrl: string, label: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes("*")) {
    throw new Error(`${label} must be an exact URL without wildcards.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} must be a valid URL.`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${label} must use http or https.`);
  }

  return parsed;
}

export function resolveAuthEnvConfig(
  env: NodeJS.ProcessEnv = process.env
): ResolvedAuthEnvConfig {
  const isProduction = env.NODE_ENV === "production";
  const secret = env.BETTER_AUTH_SECRET?.trim() ?? "";

  if (Buffer.byteLength(secret, "utf8") < MIN_SECRET_BYTES) {
    throw new Error(
      "BETTER_AUTH_SECRET must be set and at least 32 bytes long."
    );
  }

  const rawBaseUrl = env.BETTER_AUTH_URL?.trim();
  const isPreview = env.VERCEL_ENV === "preview";
  const rawVercelUrl = env.VERCEL_URL?.trim();

  let baseURL: string;
  if (rawBaseUrl) {
    const parsed = parseExactOriginUrl(rawBaseUrl, "BETTER_AUTH_URL");
    baseURL = parsed.origin;
  } else if (isPreview && rawVercelUrl) {
    const parsed = parseExactOriginUrl(
      `https://${rawVercelUrl}`,
      "VERCEL_URL"
    );
    baseURL = parsed.origin;
  } else if (!isProduction) {
    baseURL = "http://localhost:3000";
  } else {
    throw new Error("BETTER_AUTH_URL must be set in production.");
  }

  const trustedOrigins = [new URL(baseURL).origin];
  if (isPreview && rawVercelUrl) {
    const previewOrigin = parseExactOriginUrl(
      `https://${rawVercelUrl}`,
      "VERCEL_URL"
    ).origin;
    if (!trustedOrigins.includes(previewOrigin)) {
      trustedOrigins.push(previewOrigin);
    }
  }

  return {
    isProduction,
    secret,
    baseURL,
    trustedOrigins,
  };
}

export interface CreateAuthOptions {
  db?: Database;
  emailSender?: EmailSender;
  env?: NodeJS.ProcessEnv;
  now?: () => Date;
  enableNextCookies?: boolean;
}

export function createAuth(options?: CreateAuthOptions) {
  const env = options?.env ?? process.env;
  const db = options?.db ?? getDb();
  const emailSender = options?.emailSender ?? createEmailSender(env);
  const { isProduction, secret, baseURL, trustedOrigins } =
    resolveAuthEnvConfig(env);

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user,
        session,
        account,
        verification,
        rateLimit,
      },
    }),
    baseURL,
    secret,
    trustedOrigins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      autoSignIn: true,
      requireEmailVerification: false,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: false,
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-in/email": {
          window: 900,
          max: 10,
        },
        "/sign-up/email": {
          window: 3600,
          max: 5,
        },
      },
    },
    advanced: {
      useSecureCookies: isProduction,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: isProduction,
        path: "/",
      },
      ipAddress: {
        ipAddressHeaders: ["x-vercel-forwarded-for"],
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") {
          return;
        }

        const rawName =
          ctx.body && typeof ctx.body === "object" && "name" in ctx.body
            ? (ctx.body as { name: unknown }).name
            : undefined;
        const parsed = signupNameSchema.safeParse(rawName);
        if (!parsed.success) {
          throw new APIError("BAD_REQUEST", {
            message:
              "Display name must be 1 to 60 characters on a single line without control characters.",
          });
        }

        return {
          context: {
            body: {
              ...(ctx.body as Record<string, unknown>),
              name: parsed.data,
            },
          },
        };
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") {
          return;
        }

        const createdUser = ctx.context.newSession?.user;
        if (!createdUser) {
          return;
        }

        try {
          await sendInitialWelcomeEmail(
            {
              userId: createdUser.id,
              email: createdUser.email,
              name: createdUser.name,
            },
            {
              db,
              emailSender,
              now: options?.now,
            }
          );
        } catch (error) {
          const errorName =
            error && typeof error === "object" && "name" in error
              ? String((error as { name: unknown }).name)
              : "Error";
          logEmailEvent("error", {
            event: `welcome_email.signup_hook_unexpected_${errorName}`,
            userId: createdUser.id,
            errorCode: "UNKNOWN_EMAIL_ERROR",
          });
        }
      }),
    },
    plugins: options?.enableNextCookies === false ? [] : [nextCookies()],
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as {
  __applytrackAuth?: AuthInstance;
};

/**
 * Lazily initializes and caches the Better Auth instance so Next.js builds
 * do not require live database or auth env configuration at import time.
 */
export function getAuth(): AuthInstance {
  if (globalForAuth.__applytrackAuth) {
    return globalForAuth.__applytrackAuth;
  }

  const auth = createAuth();
  globalForAuth.__applytrackAuth = auth;
  return auth;
}
