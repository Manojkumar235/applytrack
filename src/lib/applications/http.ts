import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

export function unauthorizedResponse() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function notFoundResponse() {
  return NextResponse.json({ error: "Application not found" }, { status: 404 });
}

export function badRequestResponse(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function validationErrorResponse(error: z.ZodError) {
  const flattened = z.flattenError(error);
  return NextResponse.json(
    {
      error: "Validation failed",
      fieldErrors: flattened.fieldErrors,
      formErrors: flattened.formErrors,
    },
    { status: 400 }
  );
}

export type ParsedJsonObjectResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false };

export async function parseJsonObjectBody(
  request: NextRequest
): Promise<ParsedJsonObjectResult> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return { ok: false };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false };
  }

  return { ok: true, body: parsed as Record<string, unknown> };
}

export function internalErrorResponse(
  route: string,
  userId: string,
  err: unknown
) {
  const errorName =
    err && typeof err === "object" && "name" in err
      ? String((err as { name: unknown }).name)
      : "Error";

  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      event: "applications.route_error",
      route,
      userId,
      errorName,
    })
  );

  return NextResponse.json(
    { error: "Internal server error" },
    { status: 500 }
  );
}
