import Link from "next/link";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link
            href="/"
            className={`shrink-0 whitespace-nowrap text-base font-semibold tracking-tight text-slate-900 ${FOCUS_RING}`}
          >
            ApplyTrack
          </Link>
          <nav
            aria-label="Primary"
            className="flex shrink-0 items-center gap-2 sm:gap-3"
          >
            <Link
              href="/sign-in"
              className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 sm:px-3 sm:text-sm ${FOCUS_RING}`}
            >
              Sign In
            </Link>
            <Link
              href="/sign-up"
              className={`whitespace-nowrap rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 sm:px-3.5 sm:text-sm ${FOCUS_RING}`}
            >
              Create free account
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-16">
        <div className="text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Track every job application without losing a follow-up.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600">
            A calm, focused workspace to organize your job search—keep stages,
            external resume links, follow-up dates, and private interview
            remarks in one place.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/sign-up"
              className={`inline-flex w-full items-center justify-center rounded-md bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 sm:w-auto ${FOCUS_RING}`}
            >
              Create free account
            </Link>
            <Link
              href="/demo"
              className={`inline-flex w-full items-center justify-center rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:w-auto ${FOCUS_RING}`}
            >
              Try Demo Sandbox
            </Link>
          </div>
        </div>

        <section
          aria-label="Key capabilities"
          className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Stages &amp; Follow-Ups
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Move applications from applied through offer and highlight overdue
              or due-today follow-ups at a glance.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              External Resume Links
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Label the exact resume version sent to each company and link out
              safely via verified http/https URLs.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Private Interview Remarks
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Keep plain-text interview notes per application, separate from the
              summary table and owned strictly by your account.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
