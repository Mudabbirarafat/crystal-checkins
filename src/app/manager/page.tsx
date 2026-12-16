import Link from "next/link";
import { redirect } from "next/navigation";
import { currentPerson } from "@/lib/session";
import { reportsOf } from "@/lib/directory";
import { reviewsByEmployee } from "@/lib/reviews";
import { currentReviewPeriod, formatPeriod } from "@/lib/period";
import { AppHeader } from "@/components/AppHeader";
import { ScoreBadge } from "@/components/ScoreBadge";
import type { Review } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Mean of the three dimensions, to one decimal. Used only for ordering. */
function average(review: Review): number {
  return (review.outputQuality + review.attendance + review.teamwork) / 3;
}

export default async function ManagerDashboard() {
  const person = await currentPerson();
  if (!person) redirect("/login");
  if (!person.isManager) redirect("/me");

  const reports = reportsOf(person.id);
  const period = currentReviewPeriod();
  const history = await reviewsByEmployee(reports.map((r) => r.id));

  const rows = reports.map((report) => {
    const reviews = history.get(report.id) ?? [];
    const thisPeriod = reviews.find((r) => r.periodMonth === period) ?? null;
    const previous = reviews.find((r) => r.periodMonth !== period) ?? null;
    return { report, reviews, thisPeriod, previous };
  });

  const outstanding = rows.filter((row) => !row.thisPeriod);

  return (
    <>
      <AppHeader person={person} />

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink-900">
              {formatPeriod(period)} check-ins
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              {outstanding.length === 0
                ? `All ${reports.length} reviews are in.`
                : `${outstanding.length} of ${reports.length} still to write.`}
            </p>
          </div>
        </div>

        <ul className="mt-8 divide-y divide-ink-200 overflow-hidden rounded-xl border border-ink-200 bg-white">
          {rows.map(({ report, reviews, thisPeriod, previous }) => (
            <li key={report.id}>
              <Link
                href={`/manager/${report.id}`}
                className="flex items-center gap-4 px-5 py-4 transition hover:bg-ink-50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink-900">
                    {report.name}
                  </p>
                  <p className="truncate text-sm text-ink-500">
                    {report.title}
                    {reviews.length > 0 ? (
                      <>
                        {" · "}
                        {reviews.length} month
                        {reviews.length === 1 ? "" : "s"} on record
                      </>
                    ) : null}
                  </p>
                </div>

                {thisPeriod ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <ScoreBadge score={thisPeriod.outputQuality} size="sm" />
                    <ScoreBadge score={thisPeriod.attendance} size="sm" />
                    <ScoreBadge score={thisPeriod.teamwork} size="sm" />
                  </div>
                ) : previous ? (
                  <p className="shrink-0 text-xs text-ink-400">
                    last month avg {average(previous).toFixed(1)}
                  </p>
                ) : null}

                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                    thisPeriod
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {thisPeriod ? "Done" : "To write"}
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-6 text-xs leading-relaxed text-ink-500">
          You only see your own reports. The check is enforced on the server as
          well as in this list — an employee id posted directly to the API is
          rejected if they do not report to you.
        </p>
      </main>
    </>
  );
}
