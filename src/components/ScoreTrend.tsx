import { DIMENSIONS, type Review, type Score } from "@/lib/types";
import { formatPeriodShort } from "@/lib/period";

const LINE_COLOURS = ["#2b55ae", "#b4951f", "#2f6f52"];

/**
 * Three lines, one per dimension, over the months on record.
 *
 * Hand-drawn SVG rather than a charting library. The chart has three series,
 * a fixed 1-5 y-axis and at most a year of x — a dependency for that would be
 * ~50kB of JavaScript to render twelve line segments, and it would need its
 * own theming to match the rest of the page.
 *
 * It exists because a timeline of cards answers "what did my manager say in
 * August?" but not "am I going up or down?", and the second question is the
 * one people actually open this page with.
 */
export function ScoreTrend({ reviews }: { reviews: Review[] }) {
  // Oldest first for a left-to-right reading of time.
  const ordered = [...reviews].reverse();

  if (ordered.length < 2) {
    return (
      <p className="text-sm text-ink-500">
        A trend line appears once there are two months on record.
      </p>
    );
  }

  const width = 640;
  const height = 180;
  const padding = { top: 16, right: 16, bottom: 28, left: 28 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const x = (index: number) =>
    padding.left +
    (ordered.length === 1
      ? plotWidth / 2
      : (index / (ordered.length - 1)) * plotWidth);

  // 5 at the top, 1 at the bottom.
  const y = (score: Score) =>
    padding.top + ((5 - score) / 4) * plotHeight;

  const series = DIMENSIONS.map((dimension, i) => {
    const key =
      dimension.key === "output_quality"
        ? ("outputQuality" as const)
        : dimension.key;
    const points = ordered.map((review, index) => ({
      cx: x(index),
      cy: y(review[key] as Score),
    }));
    return {
      label: dimension.label,
      colour: LINE_COLOURS[i],
      path: points.map((p, i2) => `${i2 === 0 ? "M" : "L"}${p.cx} ${p.cy}`).join(" "),
      points,
    };
  });

  return (
    <figure className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Score trend across ${ordered.length} months for Output Quality, Attendance and Teamwork`}
      >
        {[1, 2, 3, 4, 5].map((score) => (
          <g key={score}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={y(score as Score)}
              y2={y(score as Score)}
              stroke="#e4e7ee"
              strokeWidth={1}
            />
            <text
              x={padding.left - 8}
              y={y(score as Score) + 4}
              textAnchor="end"
              fontSize={10}
              fill="#8a93a6"
            >
              {score}
            </text>
          </g>
        ))}

        {ordered.map((review, index) => (
          <text
            key={review.id}
            x={x(index)}
            y={height - 8}
            textAnchor="middle"
            fontSize={10}
            fill="#8a93a6"
          >
            {formatPeriodShort(review.periodMonth)}
          </text>
        ))}

        {series.map((line) => (
          <g key={line.label}>
            <path
              d={line.path}
              fill="none"
              stroke={line.colour}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {line.points.map((point, index) => (
              <circle
                key={index}
                cx={point.cx}
                cy={point.cy}
                r={3}
                fill="#ffffff"
                stroke={line.colour}
                strokeWidth={2}
              />
            ))}
          </g>
        ))}
      </svg>

      <figcaption className="mt-2 flex flex-wrap gap-4">
        {series.map((line) => (
          <span key={line.label} className="flex items-center gap-2 text-xs text-ink-600">
            <span
              aria-hidden
              className="inline-block h-0.5 w-5 rounded"
              style={{ background: line.colour }}
            />
            {line.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
