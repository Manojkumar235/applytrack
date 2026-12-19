import { NextResponse, type NextRequest } from "next/server";
import {
  deleteApplicationForUser,
  getApplicationByIdForUser,
  updateApplicationForUser,
} from "@/lib/applications/dal";
import {
  badRequestResponse,
  internalErrorResponse,
  notFoundResponse,
  parseJsonObjectBody,
  unauthorizedResponse,
  validationErrorResponse,
} from "@/lib/applications/http";
import {
  isValidUuid,
  updateApplicationSchema,
} from "@/lib/applications/validation";
import { getServerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const session = await getServerSession(request.headers);
  if (!session) {
    return unauthorizedResponse();
  }

  const { id } = await context.params;
  try {
    const application = await getApplicationByIdForUser(session.user.id, id);
    if (!application) {
      return notFoundResponse();
    }
    return NextResponse.json({ application }, { status: 200 });
  } catch (err) {
    return internalErrorResponse(
      "GET /api/applications/[id]",
      session.user.id,
      err
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const session = await getServerSession(request.headers);
  if (!session) {
    return unauthorizedResponse();
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return notFoundResponse();
  }

  const jsonResult = await parseJsonObjectBody(request);
  if (!jsonResult.ok) {
    return badRequestResponse("Invalid JSON request body.");
  }

  const parsed = updateApplicationSchema.safeParse(jsonResult.body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const application = await updateApplicationForUser(
      session.user.id,
      id,
      parsed.data
    );
    if (!application) {
      return notFoundResponse();
    }
    return NextResponse.json({ application }, { status: 200 });
  } catch (err) {
    return internalErrorResponse(
      "PATCH /api/applications/[id]",
      session.user.id,
      err
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const session = await getServerSession(request.headers);
  if (!session) {
    return unauthorizedResponse();
  }

  const { id } = await context.params;
  try {
    const deleted = await deleteApplicationForUser(session.user.id, id);
    if (!deleted) {
      return notFoundResponse();
    }
    return NextResponse.json({ deleted: true, id }, { status: 200 });
  } catch (err) {
    return internalErrorResponse(
      "DELETE /api/applications/[id]",
      session.user.id,
      err
    );
  }
}
