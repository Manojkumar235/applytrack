import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { listApplicationsForUser } from "@/lib/applications/dal";
import { getServerSession } from "@/lib/auth/session";
import { getWelcomeEmailStatusForUser } from "@/lib/email/welcome-service";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/sign-in");
  }

  const [initialApplications, initialWelcomeStatus] = await Promise.all([
    listApplicationsForUser(session.user.id, { archived: false }),
    getWelcomeEmailStatusForUser(session.user.id),
  ]);

  return (
    <DashboardClient
      userName={session.user.name}
      initialApplications={initialApplications}
      initialWelcomeStatus={initialWelcomeStatus}
    />
  );
}
