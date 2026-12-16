import { redirect } from "next/navigation";
import { currentPerson } from "@/lib/session";
import { findPerson } from "@/lib/directory";
import { reviewsForEmployee } from "@/lib/reviews";
import { formatPeriod } from "@/lib/period";
import { AppHeader } from "@/components/AppHeader";
import { ScoreTrend } from "@/components/ScoreTrend";
import { ReviewTimeline } from "@/components/ReviewTimeline";
import { DIMENSIONS, type Review, type Score } from "@/lib/types";

export const dynamic = "force-dynamic";

function scoreOf(review: Review, key: (typeof DIMENSIONS)[number]["key"]): Score {
  if (key === "output_quality") return review.outputQuality;
  if (key === "attendance") return review.attendance;
  return review.teamwork;
}

export default async function EmployeePage() {
  const person = await currentPerson();
  if (!person) redirect("/login");

  // A manager visiting /me would see an empty page; send them where their work
  // is instead. Managers are not reviewed in this prototype.
  if (person.isManager) redirect("/manager");

  const reviews = await reviewsForEmployee(person.id);
  const manager = findPerson(person.managerId);
  const latest = reviews[0] ?? null;

  return (
    <>
      <AppHeader person={person} />

      <main className="mx-auto max-w-3xl px-6 py-10">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">
            Your check-ins
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {reviews.length === 0
              ? "Nothing on record yet."
              : `${reviews.length} month${reviews.length === 1 ? "" : "s"} on record`}
            {manager ? ` · reviewed by ${manager.name}` : ""}
          </p>
        </header>

        {latest ? (
          <section className="mt-8 rounded-xl border border-ink-200 bg-white p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
              {formatPeriod(latest.periodMonth)} — most recent
            </h2>
            <dl className="mt-4 grid grid-cols-3 gap-4">
              {DIMENSIONS.map((dimension) => (
                <div key={dimension.key}>
                  <dt className="text-xs text-ink-500">{dimension.label}</dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink-900">
                    {scoreOf(latest, dimension.key)}
                    <span className="text-base font-normal text-ink-400">/5</span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {reviews.length >= 2 ? (
          <section className="mt-8">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
              Over time
            </h2>
            <div className="mt-3 rounded-xl border border-ink-200 bg-white p-5">
              <ScoreTrend reviews={reviews} />
            </div>
          </section>
        ) : null}

        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
            Month by month
          </h2>
          <div className="mt-4">
            <ReviewTimeline reviews={reviews} />
          </div>
        </section>

        <p className="mt-10 text-xs leading-relaxed text-ink-500">
          You see your own reviews and nobody else&apos;s. The feedback above is
          your manager&apos;s own words — nothing on this page is written or
          rewritten by a model.
        </p>
      </main>
    </>
  );
}
