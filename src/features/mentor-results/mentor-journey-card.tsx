"use client";

// "Bütün sprintlerdeki yolculuğun" of the mentor (Efe, 23 Ara): the chosen score over the periods as a filled
// line on a zoomed axis, the change written between the points, the newest point emphasised. A missing score is
// a gap, never 0. The numbers are already on the page, so choosing a score does not change the address.
import { useEffect, useId, useRef, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Delta, formatSignedOne } from "@/components/ui-kit/change-bars";
import { FilterSelect } from "@/components/ui-kit/filter-select";
import { formatScaleTick, scoreScale } from "@/features/growth-comparison/side-style";
import { formatScore } from "@/features/results/calculate-results";
import { compactPeriodLabels } from "@/features/results/period-axis-labels";
import { DELTA_COLORS } from "@/lib/ui-kit/chart-colors";
import { enterDelay } from "@/lib/ui-kit/chart-enter";

import { type MentorJourney, metricValues, OVERALL_METRIC, shownDifference, totalChange } from "./mentor-journey";

const MIN_WIDTH = 760;
/** Room for one period; with more periods the chart grows and scrolls sideways. */
const MIN_STEP = 112;
const TOP = 44;
const BOTTOM = 262;
const HEIGHT = 312;
const LEFT = 78;
const RIGHT_PAD = 52;

/** Axis label in at most two lines: "Program İzleme S1 sonu" → "Program İzleme" / "S1 sonu". */
function labelLines(label: string): string[] {
  const cut = label.length > 14 ? label.search(/\s+S\d/) : -1;
  return cut > 0 ? [label.slice(0, cut), label.slice(cut).trim()] : [label];
}

export function MentorJourneyCard({ journey }: { journey: MentorJourney }) {
  const [metric, setMetric] = useState(OVERALL_METRIC);
  const values = metricValues(journey, metric);
  const change = totalChange(values);
  const scale = scoreScale(values);
  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <CardTitle as="h2">Bütün sprintlerdeki yolculuğun</CardTitle>
          {change !== null && (
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm">
              İlk sprintten bu yana toplam <Delta value={change} />
            </p>
          )}
        </div>
        {journey.competencies.length > 0 && (
          <FilterSelect
            label="Puan"
            selectedValue={metric}
            onSelect={setMetric}
            options={[
              { value: OVERALL_METRIC, label: "Genel puan", href: "#" },
              ...journey.competencies.map(({ id, name }) => ({ value: id, label: name, href: "#" })),
            ]}
          />
        )}
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-2">
        {values.every((value) => value === null) ? (
          <p className="text-sm text-[var(--text-secondary)]">Bu puanda gösterilecek sonuç yok.</p>
        ) : (
          <>
            {/* key: the line is drawn again for another score. */}
            <JourneyChart key={metric} labels={journey.points.map((point) => point.label)} values={values} scale={scale} />
            {scale.zoomed && (
              <p className="text-xs text-[var(--text-secondary)]">Eksen {scale.label} aralığında yakınlaştırılmıştır.</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function JourneyChart({ labels, values, scale }: { labels: readonly string[]; values: readonly (number | null)[]; scale: ReturnType<typeof scoreScale> }) {
  const gradientId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  // When the chart is wider than its card, start at the newest period.
  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, []);
  const width = Math.max(MIN_WIDTH, LEFT + RIGHT_PAD + (labels.length - 1) * MIN_STEP);
  const right = width - RIGHT_PAD;
  const axis = compactPeriodLabels(labels);
  const step = labels.length > 1 ? (right - LEFT) / (labels.length - 1) : 0;
  const x = (index: number) => (labels.length > 1 ? LEFT + index * step : (LEFT + right) / 2);
  const y = (score: number) => BOTTOM - (scale.percent(score) / 100) * (BOTTOM - TOP);
  const dots = values.flatMap((value, index) => (value === null ? [] : [{ index, value, x: x(index), y: y(value) }]));
  const last = dots[dots.length - 1]!;
  // Only neighbouring periods are joined: a period without a score breaks the line.
  const segments = dots.flatMap((dot, i) => {
    const next = dots[i + 1];
    return next && next.index === dot.index + 1 ? [{ from: dot, to: next }] : [];
  });
  // One filled area per unbroken run, so no seams show between periods.
  const runs = dots.reduce<(typeof dots)[]>((all, dot) => {
    const run = all[all.length - 1];
    if (run && run[run.length - 1]!.index + 1 === dot.index) run.push(dot);
    else all.push([dot]);
    return all;
  }, []);
  const spoken = labels.map((label, index) => `${label} ${values[index] == null ? "puan yok" : formatScore(values[index]!)}`).join(", ");
  return (
    <div ref={scroller} className="overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={`Dönemlere göre puanın: ${spoken}`} className="w-full" style={{ minWidth: width > MIN_WIDTH ? width : 480 }}>
        <defs>
          <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={TOP} y2={BOTTOM}>
            <stop offset="0" stopColor="var(--accent-default)" stopOpacity={0.45} />
            <stop offset="1" stopColor="var(--accent-default)" stopOpacity={0.04} />
          </linearGradient>
        </defs>
        {scale.ticks.map((tick) => (
          <g key={tick}>
            <line x1={48} x2={width - 8} y1={y(tick)} y2={y(tick)} stroke="var(--border-default)" />
            <text x={38} y={y(tick) + 4} textAnchor="end" fontSize={13} fill="var(--text-secondary)">
              {formatScaleTick(tick)}
            </text>
          </g>
        ))}
        <g className="overview-trend-rise">
          {runs.map((run) => {
            const line = run.map((dot, i) => `${i === 0 ? "M" : "L"}${dot.x} ${dot.y}`).join("");
            return (
              <g key={run[0]!.index}>
                <path d={`${line}V${BOTTOM}H${run[0]!.x}Z`} fill={`url(#${gradientId})`} />
                <path d={line} fill="none" stroke="var(--accent-default)" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
              </g>
            );
          })}
        </g>
        {segments.map(({ from, to }) => {
          const difference = shownDifference(from.value, to.value);
          const color = difference > 0 ? DELTA_COLORS.up : difference < 0 ? DELTA_COLORS.down : DELTA_COLORS.same;
          const centre = { x: (from.x + to.x) / 2, y: Math.min(BOTTOM - 14, (from.y + to.y) / 2 + 28) };
          return (
            <g key={from.index} data-journey-delta="" className="overview-ring-label" style={{ animationDelay: enterDelay(0.8) }}>
              <rect x={centre.x - 29} y={centre.y - 12} width={58} height={24} rx={4} fill={`color-mix(in srgb, ${color} 16%, var(--bg-surface))`} />
              <text x={centre.x} y={centre.y + 4.5} textAnchor="middle" fontSize={13} fontWeight={600} fill={color}>
                {difference === 0 ? "" : difference > 0 ? "↑ " : "↓ "}
                {formatSignedOne(difference)}
              </text>
            </g>
          );
        })}
        {dots.map((dot) => {
          const isLast = dot === last;
          return (
            <g key={dot.index}>
              <circle cx={dot.x} cy={dot.y} r={isLast ? 10 : 6} fill={isLast ? "var(--accent-default)" : "var(--bg-surface)"} stroke="var(--accent-default)" strokeWidth={isLast ? 0 : 3.5} />
              <text x={dot.x} y={dot.y - (isLast ? 18 : 15)} textAnchor="middle" fontSize={isLast ? 20 : 15} fontWeight={700} fill="var(--text-primary)">
                {formatScore(dot.value)}
              </text>
            </g>
          );
        })}
        {axis.map((label, index) => (
          <text key={label} x={x(index)} y={HEIGHT - 26} textAnchor="middle" fontSize={13} fontWeight={index === last.index ? 700 : 400} fill={index === last.index ? "var(--text-primary)" : "var(--text-secondary)"}>
            <title>{labels[index]}</title>
            {labelLines(label).map((line, i) => (
              <tspan key={line} x={x(index)} dy={i === 0 ? 0 : 16}>
                {line}
              </tspan>
            ))}
          </text>
        ))}
      </svg>
    </div>
  );
}
