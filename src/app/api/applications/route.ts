import { NextResponse, type NextRequest } from "next/server";
import {
  createApplicationForUser,
  listApplicationsForUser,
} from "@/lib/applications/dal";
import {
  badRequestResponse,
  internalErrorResponse,
  parseJsonObjectBody,
  unauthorizedResponse,
  validationErrorResponse,
} from "@/lib/applications/http";
import {
  createApplicationSchema,
  listApplicationsQuerySchema,
} from "@/lib/applications/validation";
import { getServerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await getServerSession(request.headers);
  if (!session) {
    return unauthorizedResponse();
  }

  const queryParsed = listApplicationsQuerySchema.safeParse({
    archived: request.nextUrl.searchParams.get("archived") ?? undefined,
    stage: request.nextUrl.searchParams.get("stage") ?? undefined,
    followUp: request.nextUrl.searchParams.get("followUp") ?? undefined,
    today: request.nextUrl.searchParams.get("today") ?? undefined,
  });

  if (!queryParsed.success) {
    return validationErrorResponse(queryParsed.error);
  }

  try {
    const applications = await listApplicationsForUser(session.user.id, {
      archived: queryParsed.data.archived === "true",
      stage: queryParsed.data.stage,
      followUpOnly: queryParsed.data.followUp === "due",
      referenceDate: queryParsed.data.today,
    });
    return NextResponse.json({ applications }, { status: 200 });
  } catch (err) {
    return internalErrorResponse(
      "GET /api/applications",
      session.user.id,
      err
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(request.headers);
  if (!session) {
    return unauthorizedResponse();
  }

  const jsonResult = await parseJsonObjectBody(request);
  if (!jsonResult.ok) {
    return badRequestResponse("Invalid JSON request body.");
  }

  const parsed = createApplicationSchema.safeParse(jsonResult.body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const application = await createApplicationForUser(
      session.user.id,
      parsed.data
    );
    return NextResponse.json({ application }, { status: 201 });
  } catch (err) {
    return internalErrorResponse(
      "POST /api/applications",
      session.user.id,
      err
    );
  }
}
