import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import { getWelcomeEmailStatusForUser } from "@/lib/email/welcome-service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await getServerSession(request.headers);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const status = await getWelcomeEmailStatusForUser(session.user.id);
  return NextResponse.json(status, { status: 200 });
}
