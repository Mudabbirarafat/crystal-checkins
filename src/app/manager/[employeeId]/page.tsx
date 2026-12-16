import { notFound, redirect } from "next/navigation";
import { currentPerson } from "@/lib/session";
import { canReview, findPerson } from "@/lib/directory";
import { reviewsForEmployee } from "@/lib/reviews";
import { currentReviewPeriod } from "@/lib/period";
import { AppHeader } from "@/components/AppHeader";
import { ScoreTrend } from "@/components/ScoreTrend";
import { ReviewTimeline } from "@/components/ReviewTimeline";
import { ReviewForm } from "./ReviewForm";

export const dynamic = "force-dynamic";

export default async function WriteReviewPage({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  const { employeeId } = await params;

  const manager = await currentPerson();
  if (!manager) redirect("/login");
  if (!manager.isManager) redirect("/me");

  const employee = findPerson(employeeId);
  if (!employee) notFound();

  // Not a redirect and not a 403 page: as far as this manager is concerned,
  // someone else's report is simply not a page that exists.
  if (!canReview(manager.id, employee.id)) notFound();

  const history = await reviewsForEmployee(employee.id);
  const period = currentReviewPeriod();
  const existing = history.find((review) => review.periodMonth === period) ?? null;

  return (
    <>
      <AppHeader person={manager} backHref="/manager" backLabel="All reports" />

      <main className="mx-auto max-w-5xl px-6 py-10">
        <header className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">
            {employee.name}
          </h1>
          <p className="mt-1 text-sm text-ink-600">{employee.title}</p>
        </header>

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
          <ReviewForm
            employeeId={employee.id}
            employeeName={employee.name}
            defaultPeriod={period}
            existing={existing}
            knownPeriods={history.map((review) => review.periodMonth)}
          />

          <aside className="space-y-8">
            {history.length > 0 ? (
              <section>
                <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
                  Trend
                </h2>
                <div className="mt-3 rounded-xl border border-ink-200 bg-white p-4">
                  <ScoreTrend reviews={history} />
                </div>
              </section>
            ) : null}

            <section>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
                What you wrote before
              </h2>
              <div className="mt-3">
                <ReviewTimeline reviews={history} compact />
              </div>
            </section>
          </aside>
        </div>
      </main>
    </>
  );
}
