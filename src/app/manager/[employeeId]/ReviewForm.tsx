"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DIMENSIONS, type Review, type ReviewCheck, type Score } from "@/lib/types";
import { COMMENT_MIN } from "@/lib/validation";
import { formatPeriod, recentPeriods } from "@/lib/period";
import { CheckPanel } from "@/components/CheckPanel";

const SCORES: Score[] = [1, 2, 3, 4, 5];

export function ReviewForm({
  employeeId,
  employeeName,
  defaultPeriod,
  existing,
  knownPeriods,
}: {
  employeeId: string;
  employeeName: string;
  defaultPeriod: string;
  existing: Review | null;
  knownPeriods: string[];
}) {
  const router = useRouter();

  const [period, setPeriod] = useState(defaultPeriod);
  const [outputQuality, setOutputQuality] = useState<Score>(
    existing?.outputQuality ?? 3,
  );
  const [attendance, setAttendance] = useState<Score>(existing?.attendance ?? 3);
  const [teamwork, setTeamwork] = useState<Score>(existing?.teamwork ?? 3);
  const [comment, setComment] = useState(existing?.comment ?? "");

  const [check, setCheck] = useState<ReviewCheck | null>(null);
  /**
   * The draft the check was run against.
   *
   * Without this, a manager checks a comment, fixes it, and keeps looking at a
   * verdict about the old text. Keeping the checked snapshot lets the panel
   * say plainly that it is out of date rather than quietly lying.
   */
  const [checkedDraft, setCheckedDraft] = useState<string | null>(null);

  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const periods = useMemo(() => recentPeriods(defaultPeriod, 12).reverse(), [
    defaultPeriod,
  ]);

  const trimmed = comment.trim();
  const tooShort = trimmed.length < COMMENT_MIN;
  const stale = check !== null && checkedDraft !== snapshot();
  const alreadyWritten = knownPeriods.includes(period);

  function snapshot(): string {
    return JSON.stringify({ period, outputQuality, attendance, teamwork, comment });
  }

  function draftPayload() {
    return {
      employeeId,
      periodMonth: period,
      outputQuality,
      attendance,
      teamwork,
      comment,
    };
  }

  async function runCheck() {
    setChecking(true);
    setError(null);
    try {
      const response = await fetch("/api/review-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(draftPayload()),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error ?? "The check could not run.");
        return;
      }
      setCheck(body.check as ReviewCheck);
      setCheckedDraft(snapshot());
    } catch {
      setError("Could not reach the server to run the check.");
    } finally {
      setChecking(false);
    }
  }

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...draftPayload(),
          comment: trimmed,
          // Only attach a verdict that matches what is on screen right now.
          check: stale ? undefined : check ?? undefined,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error ?? "The review could not be saved.");
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError("Could not reach the server to save the review.");
    } finally {
      setSubmitting(false);
    }
  }

  const setters: Record<string, (score: Score) => void> = {
    output_quality: setOutputQuality,
    attendance: setAttendance,
    teamwork: setTeamwork,
  };
  const values: Record<string, Score> = {
    output_quality: outputQuality,
    attendance,
    teamwork,
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-6"
    >
      <section className="rounded-xl border border-ink-200 bg-white p-5">
        <label htmlFor="period" className="block text-sm font-medium text-ink-800">
          Month under review
        </label>
        <select
          id="period"
          value={period}
          onChange={(event) => {
            setPeriod(event.target.value);
            setSaved(false);
          }}
          className="mt-2 rounded-lg border border-ink-300 bg-white px-3 py-2 text-sm text-ink-900 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-400/30"
        >
          {periods.map((value) => (
            <option key={value} value={value}>
              {formatPeriod(value)}
            </option>
          ))}
        </select>
        {alreadyWritten ? (
          <p className="mt-2 text-xs text-amber-800">
            {formatPeriod(period)} already has a review. Submitting replaces it
            rather than adding a second one.
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-ink-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-ink-800">Scores</h2>
        <div className="mt-4 space-y-5">
          {DIMENSIONS.map((dimension) => (
            <fieldset key={dimension.key}>
              <legend className="text-sm font-medium text-ink-900">
                {dimension.label}
              </legend>
              <p className="mt-0.5 text-xs text-ink-500">{dimension.hint}</p>
              <div className="mt-2 flex gap-2">
                {SCORES.map((score) => {
                  const active = values[dimension.key] === score;
                  return (
                    <button
                      key={score}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setters[dimension.key](score);
                        setSaved(false);
                      }}
                      className={`h-10 w-10 rounded-lg border text-sm font-semibold tabular-nums transition ${
                        active
                          ? "border-accent-500 bg-accent-500 text-white"
                          : "border-ink-300 bg-white text-ink-700 hover:border-ink-400"
                      }`}
                    >
                      {score}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-ink-200 bg-white p-5">
        <label htmlFor="comment" className="block text-sm font-medium text-ink-800">
          Feedback for {employeeName}
        </label>
        <p className="mt-0.5 text-xs text-ink-500">
          They will read this word for word.
        </p>
        <textarea
          id="comment"
          value={comment}
          rows={8}
          onChange={(event) => {
            setComment(event.target.value);
            setSaved(false);
          }}
          className="mt-3 w-full rounded-lg border border-ink-300 bg-white px-3 py-2 text-sm leading-relaxed text-ink-900 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-400/30"
          placeholder="What they did this month, and what you would like to see next month."
        />
        <p className="mt-2 text-xs text-ink-500">
          {trimmed.length} characters
          {tooShort ? ` — at least ${COMMENT_MIN} to submit` : ""}
        </p>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void runCheck()}
            disabled={checking || submitting}
            className="rounded-lg border border-accent-500 px-4 py-2.5 text-sm font-medium text-accent-600 transition hover:bg-accent-500/5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {checking ? (
              <span className="thinking">Reading your draft…</span>
            ) : check ? (
              "Check again"
            ) : (
              "Check this review"
            )}
          </button>

          <button
            type="submit"
            disabled={submitting || checking || tooShort}
            className="rounded-lg bg-accent-500 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-accent-600 disabled:cursor-not-allowed disabled:bg-ink-300"
          >
            {submitting ? "Saving…" : "Submit review"}
          </button>

          {saved ? (
            <span className="text-sm font-medium text-emerald-700">
              Saved. {employeeName} can see it now.
            </span>
          ) : null}
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        ) : null}

        <CheckPanel check={check} stale={stale} busy={checking} />
      </section>
    </form>
  );
}
