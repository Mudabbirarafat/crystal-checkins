import { ISSUE_LABELS, type ReviewCheck } from "@/lib/types";

/**
 * What the AI reviewer found.
 *
 * Deliberate choices in here, because this panel is where a feature like this
 * either earns its place or becomes an irritant:
 *
 * - No "apply suggestion" button, because there is nothing to apply. The panel
 *   asks questions; the manager answers them in their own words. A one-click
 *   rewrite would put a model's sentences into a permanent record of a real
 *   person's performance under a manager's name.
 *
 * - Strengths come first. A tool that only ever lists faults gets closed
 *   unread by the third month.
 *
 * - The panel never covers or disables the submit button. It is advice.
 *
 * - When only the offline guard ran, it says so rather than passing reduced
 *   checks off as the full thing.
 */
export function CheckPanel({
  check,
  stale,
  busy,
}: {
  check: ReviewCheck | null;
  stale: boolean;
  busy: boolean;
}) {
  if (busy && !check) {
    return (
      <div className="rounded-xl border border-ink-200 bg-white p-5">
        <p className="thinking text-sm text-ink-500">
          Reading your draft against the scores and the last few months…
        </p>
      </div>
    );
  }

  if (!check) {
    return (
      <div className="rounded-xl border border-dashed border-ink-300 p-5">
        <p className="text-sm text-ink-600">
          <strong className="font-medium text-ink-800">
            Before you submit:
          </strong>{" "}
          run a check. It reads your draft against the scores you just entered
          and the last few months of this person&apos;s reviews, and tells you
          what an employee reading it would still not know.
        </p>
        <p className="mt-2 text-xs text-ink-500">
          It never writes feedback for you, and it never blocks submitting.
        </p>
      </div>
    );
  }

  const ready = check.verdict === "ready";

  return (
    <div
      className={`rounded-xl border p-5 ${
        stale
          ? "border-ink-300 bg-ink-50"
          : ready
            ? "border-emerald-300 bg-emerald-50/50"
            : "border-amber-300 bg-amber-50/40"
      }`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            stale
              ? "bg-ink-200 text-ink-700"
              : ready
                ? "bg-emerald-600 text-white"
                : "bg-amber-600 text-white"
          }`}
        >
          {stale ? "Out of date" : ready ? "Ready to send" : "Worth another pass"}
        </span>

        {check.source === "local" ? (
          <span className="text-xs text-ink-600">
            Reduced check — the AI reviewer could not be reached, so only the
            offline rules ran.
          </span>
        ) : null}
      </div>

      {stale ? (
        <p className="mt-3 text-sm text-ink-600">
          You have edited the review since this ran. Check again to see what it
          says about the current draft.
        </p>
      ) : null}

      {check.strengths.length > 0 ? (
        <ul className="mt-4 space-y-1.5">
          {check.strengths.map((strength) => (
            <li key={strength} className="flex gap-2 text-sm text-ink-700">
              <span aria-hidden className="text-emerald-600">
                ✓
              </span>
              <span>{strength}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {check.issues.length > 0 ? (
        <ul className="mt-4 space-y-3">
          {check.issues.map((issue) => (
            <li key={issue.type}>
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                {ISSUE_LABELS[issue.type]}
              </p>
              <p className="mt-0.5 text-sm text-ink-800">{issue.detail}</p>
            </li>
          ))}
        </ul>
      ) : null}

      {check.questions.length > 0 ? (
        <div className="mt-5 border-t border-ink-200 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
            Answer these in your own words
          </p>
          <ul className="mt-2 space-y-1.5">
            {check.questions.map((question) => (
              <li key={question} className="flex gap-2 text-sm text-ink-700">
                <span aria-hidden className="text-ink-400">
                  →
                </span>
                <span>{question}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {ready && check.issues.length === 0 && check.questions.length === 0 ? (
        <p className="mt-3 text-sm text-ink-700">
          Nothing to flag. This names specific things and gives something to act
          on.
        </p>
      ) : null}
    </div>
  );
}
