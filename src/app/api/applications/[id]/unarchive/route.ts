import { NextResponse, type NextRequest } from "next/server";
import { unarchiveApplicationForUser } from "@/lib/applications/dal";
import {
  internalErrorResponse,
  notFoundResponse,
  unauthorizedResponse,
} from "@/lib/applications/http";
import { getServerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const session = await getServerSession(request.headers);
  if (!session) {
    return unauthorizedResponse();
  }

  const { id } = await context.params;
  try {
    const application = await unarchiveApplicationForUser(session.user.id, id);
    if (!application) {
      return notFoundResponse();
    }
    return NextResponse.json({ application }, { status: 200 });
  } catch (err) {
    return internalErrorResponse(
      "POST /api/applications/[id]/unarchive",
      session.user.id,
      err
    );
  }
}
