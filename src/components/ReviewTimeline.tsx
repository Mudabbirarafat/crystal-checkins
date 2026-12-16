import { DIMENSIONS, type Review, type Score } from "@/lib/types";
import { formatPeriod } from "@/lib/period";
import { ScoreBadge } from "./ScoreBadge";

function scoreOf(review: Review, key: (typeof DIMENSIONS)[number]["key"]): Score {
  if (key === "output_quality") return review.outputQuality;
  if (key === "attendance") return review.attendance;
  return review.teamwork;
}

/**
 * The month-by-month history, newest first.
 *
 * A left rail with a dot per month rather than a table. Feedback is prose and
 * the point of this screen is to read it; a table would compress the comment
 * into a cell and make the scores the main event, which gets the emphasis
 * exactly backwards for the person being reviewed.
 */
export function ReviewTimeline({
  reviews,
  compact = false,
}: {
  reviews: Review[];
  compact?: boolean;
}) {
  if (reviews.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-ink-300 px-4 py-6 text-sm text-ink-500">
        No check-ins on record yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-5 border-l border-ink-200 pl-6">
      {reviews.map((review) => (
        <li key={review.id} className="relative">
          <span
            aria-hidden
            className="absolute -left-[29px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-accent-500"
          />

          <article className="rounded-xl border border-ink-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink-900">
                {formatPeriod(review.periodMonth)}
              </h3>
              <div className="flex items-center gap-1.5">
                {DIMENSIONS.map((dimension) => (
                  <ScoreBadge
                    key={dimension.key}
                    score={scoreOf(review, dimension.key)}
                    size="sm"
                  />
                ))}
              </div>
            </div>

            {!compact ? (
              <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-ink-500">
                {DIMENSIONS.map((dimension) => (
                  <div key={dimension.key}>
                    <dt>{dimension.label}</dt>
                    <dd className="font-medium text-ink-800">
                      {scoreOf(review, dimension.key)}/5
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            <p
              className={`prose-feedback mt-3 text-sm text-ink-700 ${
                compact ? "line-clamp-4" : ""
              }`}
            >
              {review.comment}
            </p>
          </article>
        </li>
      ))}
    </ol>
  );
}
