"use client";

// "Bütün sprintlerdeki yolculuğun" of the mentor (Efe, 23 Ara): the chosen score over the periods as a filled
// line on a zoomed axis, the change written between the points, the newest point emphasised. A missing score is
// a gap, never 0. The numbers are already on the page, so choosing a score does not change the address.
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Delta, formatSignedOne } from "@/components/ui-kit/change-bars";
import { FilterSelect } from "@/components/ui-kit/filter-select";
import { formatScaleTick, scoreScale } from "@/features/growth-comparison/side-style";
import { formatScore } from "@/features/results/calculate-results";
import { DELTA_COLORS } from "@/lib/ui-kit/chart-colors";
import { enterDelay } from "@/lib/ui-kit/chart-enter";

import { type JourneyIteration, type MentorJourney, metricValues, OVERALL_METRIC, shortSprintLabels, shownDifference, teamLabels, totalChange } from "./mentor-journey";

/** Drawn in real pixels: the chart fills its card, and only a narrow one scrolls sideways. */
const DEFAULT_SIZE = { width: 640, height: 320 };
const AXIS_WIDTH = 34;
const TOP = 44;
const SIDE = 42;
const LABEL_ROOM = 34;
/** Least room between two periods; nine periods fit the card at 1440. */
const MIN_STEP = 62;
/** With the team under the sprint name, one word a line. */
const TEAM_STEP = 80;
const TEAM_LINE = 13;
const SCROLLBAR_ROOM = 14;

export function MentorJourneyCard({
  journey,
  iterations,
  selectedIteration,
  onIteration,
}: {
  journey: MentorJourney;
  /** Empty when there is nothing to choose. */
  iterations: readonly JourneyIteration[];
  selectedIteration: string;
  onIteration: (key: string) => void;
}) {
  const [chosenMetric, setMetric] = useState(OVERALL_METRIC);
  // A competency that this iteration did not ask falls back to the overall score.
  const metric = journey.competencies.some(({ id }) => id === chosenMetric) ? chosenMetric : OVERALL_METRIC;
  const values = metricValues(journey, metric);
  const change = totalChange(values);
  const scale = scoreScale(values);
  const [size, setSize] = useState(DEFAULT_SIZE);
  const measure = useCallback((box: HTMLDivElement) => {
    const observer = new ResizeObserver(() => setSize({ width: box.clientWidth, height: box.clientHeight }));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {iterations.length > 0 && (
          <FilterSelect
            label="İterasyon"
            selectedValue={selectedIteration}
            onSelect={onIteration}
            options={iterations.map(({ key, label }) => ({ value: key, label, href: "#" }))}
          />
        )}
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
        </div>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-1 flex-col gap-2">
        {values.every((value) => value === null) ? (
          <p className="text-sm text-[var(--text-secondary)]">Bu puanda gösterilecek sonuç yok.</p>
        ) : (
          <>
            {/* key: the line is drawn again for another score or iteration. */}
            <div ref={measure} className="relative min-h-80 flex-1">
              <JourneyChart key={`${selectedIteration}-${metric}`} labels={journey.points.map((point) => point.label)} values={values} scale={scale} size={size} />
            </div>
            {scale.zoomed && (
              <p className="text-xs text-[var(--text-secondary)]">Eksen {scale.label} aralığında yakınlaştırılmıştır.</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function JourneyChart({
  labels,
  values,
  scale,
  size,
}: {
  labels: readonly string[];
  values: readonly (number | null)[];
  scale: ReturnType<typeof scoreScale>;
  size: { width: number; height: number };
}) {
  const gradientId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  // When the chart is wider than its card, start at the newest period.
  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [size.width]);
  const teams = teamLabels(labels).map((team) => team?.split(/\s+/) ?? []);
  const teamLines = Math.max(0, ...teams.map((words) => words.length));
  const room = Math.max(0, size.width - AXIS_WIDTH);
  const width = Math.max(room, SIDE * 2 + (labels.length - 1) * (teamLines > 0 ? TEAM_STEP : MIN_STEP));
  const height = size.height - (width > room ? SCROLLBAR_ROOM : 0);
  const right = width - SIDE;
  const labelY = height - 8 - teamLines * TEAM_LINE;
  const bottom = height - LABEL_ROOM - teamLines * TEAM_LINE;
  const axis = shortSprintLabels(labels);
  const step = labels.length > 1 ? (right - SIDE) / (labels.length - 1) : 0;
  const x = (index: number) => (labels.length > 1 ? SIDE + index * step : (SIDE + right) / 2);
  const y = (score: number) => bottom - (scale.percent(score) / 100) * (bottom - TOP);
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
    <div className="absolute inset-0 flex">
      {/* The axis values stay in place while the chart scrolls. */}
      <svg aria-hidden="true" width={AXIS_WIDTH} height={height} className="shrink-0">
        {scale.ticks.map((tick) => (
          <text key={tick} x={AXIS_WIDTH - 8} y={y(tick) + 4} textAnchor="end" fontSize={13} fill="var(--text-secondary)">
            {formatScaleTick(tick)}
          </text>
        ))}
      </svg>
      <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
      <svg width={width} height={height} role="img" aria-label={`Dönemlere göre puanın: ${spoken}`} className="block">
        <defs>
          <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={TOP} y2={bottom}>
            <stop offset="0" stopColor="var(--accent-default)" stopOpacity={0.45} />
            <stop offset="1" stopColor="var(--accent-default)" stopOpacity={0.04} />
          </linearGradient>
        </defs>
        {scale.ticks.map((tick) => (
          <line key={tick} x1={0} x2={width} y1={y(tick)} y2={y(tick)} stroke="var(--border-default)" />
        ))}
        <g className="overview-trend-rise">
          {runs.map((run) => {
            const line = run.map((dot, i) => `${i === 0 ? "M" : "L"}${dot.x} ${dot.y}`).join("");
            return (
              <g key={run[0]!.index}>
                <path d={`${line}V${bottom}H${run[0]!.x}Z`} fill={`url(#${gradientId})`} />
                <path d={line} fill="none" stroke="var(--accent-default)" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
              </g>
            );
          })}
        </g>
        {segments.map(({ from, to }) => {
          const difference = shownDifference(from.value, to.value);
          const color = difference > 0 ? DELTA_COLORS.up : difference < 0 ? DELTA_COLORS.down : DELTA_COLORS.same;
          const centre = { x: (from.x + to.x) / 2, y: Math.min(bottom - 14, (from.y + to.y) / 2 + 28) };
          return (
            <g key={from.index} data-journey-delta="" className="overview-ring-label" style={{ animationDelay: enterDelay(0.8) }}>
              <rect x={centre.x - 25} y={centre.y - 12} width={50} height={24} rx={4} fill={`color-mix(in srgb, ${color} 16%, var(--bg-surface))`} />
              <text x={centre.x} y={centre.y + 4.5} textAnchor="middle" fontSize={12} fontWeight={600} fill={color}>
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
          <text key={index} x={x(index)} y={labelY} textAnchor="middle" fontSize={13} fontWeight={index === last.index ? 700 : 400} fill={index === last.index ? "var(--text-primary)" : "var(--text-secondary)"}>
            <title>{labels[index]}</title>
            {label}
            {teams[index]!.map((word, line) => (
              <tspan key={line} x={x(index)} dy={line === 0 ? TEAM_LINE + 2 : TEAM_LINE} fontSize={11} fontWeight={400} fill="var(--text-secondary)">
                {word}
              </tspan>
            ))}
          </text>
        ))}
      </svg>
      </div>
    </div>
  );
}
