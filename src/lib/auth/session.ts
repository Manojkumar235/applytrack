import "server-only";

import { headers } from "next/headers";
import { getAuth } from "./server";
import type { AuthSession } from "./types";

export class UnauthorizedError extends Error {
  readonly status = 401;

  constructor(message = "Unauthorized") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export async function getServerSession(
  headersInput?: Headers
): Promise<AuthSession | null> {
  const resolvedHeaders = headersInput ?? (await headers());
  const result = await getAuth().api.getSession({
    headers: resolvedHeaders,
  });

  if (!result) {
    return null;
  }

  return {
    user: {
      id: result.user.id,
      name: result.user.name,
      email: result.user.email,
      emailVerified: result.user.emailVerified,
      image: result.user.image ?? null,
      createdAt: result.user.createdAt,
      updatedAt: result.user.updatedAt,
    },
    session: {
      id: result.session.id,
      userId: result.session.userId,
      expiresAt: result.session.expiresAt,
      token: result.session.token,
      ipAddress: result.session.ipAddress ?? null,
      userAgent: result.session.userAgent ?? null,
      createdAt: result.session.createdAt,
      updatedAt: result.session.updatedAt,
    },
  };
}

export async function requireAuthSession(
  headersInput?: Headers
): Promise<AuthSession> {
  const session = await getServerSession(headersInput);
  if (!session) {
    throw new UnauthorizedError();
  }
  return session;
}
