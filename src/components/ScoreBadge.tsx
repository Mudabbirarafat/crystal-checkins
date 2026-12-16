import { SCORE_LABELS, type Score } from "@/lib/types";

const TONE: Record<Score, string> = {
  1: "bg-[var(--color-score-1)]",
  2: "bg-[var(--color-score-2)]",
  3: "bg-[var(--color-score-3)]",
  4: "bg-[var(--color-score-4)]",
  5: "bg-[var(--color-score-5)]",
};

/**
 * One score, as a number on a coloured chip.
 *
 * The number is always present and always first. Colour is a second channel,
 * not the only one — a colour-blind reader and a greyscale print both still
 * read "3/5", and the title attribute spells out what 3 means so nobody has
 * to remember the scale.
 */
export function ScoreBadge({
  score,
  label,
  size = "md",
}: {
  score: Score;
  label?: string;
  size?: "sm" | "md";
}) {
  const dims = size === "sm" ? "h-6 w-6 text-[11px]" : "h-8 w-8 text-sm";

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`${dims} ${TONE[score]} inline-flex shrink-0 items-center justify-center rounded-md font-semibold tabular-nums text-white`}
        title={`${score} of 5 — ${SCORE_LABELS[score]}`}
      >
        {score}
      </span>
      {label ? (
        <span className="text-sm text-ink-600">{label}</span>
      ) : null}
    </span>
  );
}
