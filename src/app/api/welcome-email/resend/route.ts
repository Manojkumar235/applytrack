import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import { resendWelcomeEmailForUser } from "@/lib/email/welcome-service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const session = await getServerSession(request.headers);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await resendWelcomeEmailForUser({
    userId: session.user.id,
    email: session.user.email,
    name: session.user.name,
  });

  if (result.ok) {
    return NextResponse.json(
      {
        ok: true,
        code: "SENT",
        message: "Welcome email sent.",
        status: result.status,
      },
      { status: 200 }
    );
  }

  switch (result.outcome) {
    case "COOLDOWN_ACTIVE":
      return NextResponse.json(
        {
          ok: false,
          code: "COOLDOWN_ACTIVE",
          message: "Please wait before requesting another welcome email.",
          retryAfterSeconds: result.retryAfterSeconds,
          status: result.status,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(result.retryAfterSeconds),
          },
        }
      );

    case "USER_DAILY_CAP_REACHED":
      return NextResponse.json(
        {
          ok: false,
          code: "USER_DAILY_CAP_REACHED",
          message: "Daily welcome email limit reached. Try again tomorrow.",
          status: result.status,
        },
        { status: 429 }
      );

    case "GLOBAL_CAP_REACHED":
      return NextResponse.json(
        {
          ok: false,
          code: "GLOBAL_CAP_REACHED",
          message:
            "Welcome email delivery is temporarily unavailable. Please try again later.",
          status: result.status,
        },
        { status: 429 }
      );

    case "DELIVERY_FAILED":
      return NextResponse.json(
        {
          ok: false,
          code: result.errorCode,
          message:
            "Could not deliver the welcome email right now. Please try again later.",
          status: result.status,
        },
        { status: 502 }
      );
  }
}
