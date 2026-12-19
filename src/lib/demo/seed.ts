import type { JobApplicationDetailDto } from "@/lib/applications/types";

function shiftCalendarDate(yyyyMmDd: string, offsetDays: number): string {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return shifted.toISOString().slice(0, 10);
}

export function createDemoSeedApplications(
  todayYyyyMmDd: string
): JobApplicationDetailDto[] {
  const yesterday = shiftCalendarDate(todayYyyyMmDd, -1);
  const threeDaysAgo = shiftCalendarDate(todayYyyyMmDd, -3);
  const oneWeekAgo = shiftCalendarDate(todayYyyyMmDd, -7);
  const tenDaysAgo = shiftCalendarDate(todayYyyyMmDd, -10);
  const twoWeeksAgo = shiftCalendarDate(todayYyyyMmDd, -14);
  const inThreeDays = shiftCalendarDate(todayYyyyMmDd, 3);
  const baseTimestamp = `${todayYyyyMmDd}T10:00:00.000Z`;

  return [
    {
      id: "demo-app-1",
      company: "Northstar Cloud Systems",
      role: "Senior Backend Engineer",
      source: "Employee Referral",
      stage: "applied",
      appliedDate: oneWeekAgo,
      resumeLabel: "Backend Systems v4",
      resumeUrl: "https://example.com/resumes/backend-systems-v4.pdf",
      nextFollowUpDate: threeDaysAgo,
      hasRemarks: true,
      remarks:
        "Referred by Priya from platform infrastructure. Follow up with recruiting coordinator on screening availability.",
      archivedAt: null,
      createdAt: baseTimestamp,
      updatedAt: `${yesterday}T14:30:00.000Z`,
    },
    {
      id: "demo-app-2",
      company: "Meridian Fintech",
      role: "Full-Stack Product Engineer",
      source: "Company Careers",
      stage: "interview",
      appliedDate: tenDaysAgo,
      resumeLabel: "Fullstack Ledger Resume",
      resumeUrl: "https://example.com/resumes/fullstack-ledger.pdf",
      nextFollowUpDate: todayYyyyMmDd,
      hasRemarks: true,
      remarks:
        "Completed technical screen on API idempotency and PostgreSQL indexing. System design panel scheduled for this week.",
      archivedAt: null,
      createdAt: baseTimestamp,
      updatedAt: `${todayYyyyMmDd}T09:15:00.000Z`,
    },
    {
      id: "demo-app-3",
      company: "Harborview Health Analytics",
      role: "Software Engineer II",
      source: "LinkedIn",
      stage: "screening",
      appliedDate: threeDaysAgo,
      resumeLabel: "General SWE 2026",
      resumeUrl: "https://example.com/resumes/general-swe-2026.pdf",
      nextFollowUpDate: inThreeDays,
      hasRemarks: false,
      remarks: "",
      archivedAt: null,
      createdAt: baseTimestamp,
      updatedAt: `${threeDaysAgo}T16:45:00.000Z`,
    },
    {
      id: "demo-app-4",
      company: "Kestrel Robotics",
      role: "Developer Experience Engineer",
      source: null,
      stage: "applied",
      appliedDate: twoWeeksAgo,
      resumeLabel: null,
      resumeUrl: null,
      nextFollowUpDate: null,
      hasRemarks: false,
      remarks: "",
      archivedAt: null,
      createdAt: baseTimestamp,
      updatedAt: `${twoWeeksAgo}T11:20:00.000Z`,
    },
    {
      id: "demo-app-5",
      company:
        "Pacific Northwest Distributed Observability & Telemetry Corporation",
      role: "Principal Staff Platform Reliability and Infrastructure Architect",
      source: "Direct Outreach",
      stage: "offer",
      appliedDate: twoWeeksAgo,
      resumeLabel: "Staff Architecture CV",
      resumeUrl: "https://example.com/resumes/staff-architecture-cv.pdf",
      nextFollowUpDate: null,
      hasRemarks: true,
      remarks:
        "Received written compensation breakdown; reviewing equity vesting schedule and start date options.",
      archivedAt: null,
      createdAt: baseTimestamp,
      updatedAt: `${yesterday}T18:00:00.000Z`,
    },
  ];
}
