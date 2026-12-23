"use client";

// Score lines across the participant's periods. Design rules section 7: 0–5 axis not cut, the value
// written at every point (so no tooltip), a missing score is a gap and never 0. Efe (23 Ara): the axis shows one
// short line per period ("S1 ara", compactPeriodLabels); the full name is the label's tooltip.
import { useEffect, useRef } from "react";
import { CartesianGrid, LabelList, Line, LineChart, XAxis, YAxis } from "recharts";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";

import { formatScore } from "./calculate-results";
import { compactPeriodLabels } from "./period-axis-labels";

export type JourneySeries = {
  key: string;
  name: string;
  color: string;
  dashed?: boolean;
  /** One per label. */
  values: readonly (number | null)[];
};

const TICKS = [0, 1, 2, 3, 4, 5];
/** Narrower than this per period, the labels run into each other; the chart then scrolls sideways. */
const MIN_POINT_WIDTH = 84;

export function JourneyLineChart({
  labels,
  series,
  highlights = {},
  ariaLabel,
  height = 250,
}: {
  labels: readonly string[];
  series: readonly JourneySeries[];
  /** Larger dots: point index → colour. */
  highlights?: Readonly<Record<number, string>>;
  ariaLabel: string;
  height?: number;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const axisLabels = compactPeriodLabels(labels);
  // When the chart is wider than its card, start at the newest period.
  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [labels.length]);
  const config = Object.fromEntries(series.map((item) => [item.key, { label: item.name, color: item.color }])) satisfies ChartConfig;
  const data = labels.map((_, index) => ({
    index,
    ...Object.fromEntries(series.map((item) => [item.key, item.values[index] ?? null])),
  }));
  const spoken = series
    .map((item) => {
      const points = labels.flatMap((label, index) => {
        const value = item.values[index];
        return value == null ? [] : [`${label} ${formatScore(value)}`];
      });
      return `${series.length > 1 ? `${item.name}: ` : ""}${points.join(", ") || "puan yok"}`;
    })
    .join("; ");
  // The upper of two lines gets its labels above, the lower one below.
  const isLower = (item: JourneySeries, index: number) =>
    series.some((other) => {
      const own = item.values[index];
      const its = other.values[index];
      return other !== item && own != null && its != null && (its > own || (its === own && series.indexOf(other) < series.indexOf(item)));
    });

  return (
    <div ref={scroller} className="overflow-x-auto">
      <ChartContainer
        config={config}
        role="img"
        aria-label={`${ariaLabel}: ${spoken}`}
        className="aspect-auto w-full"
        style={{ height, minWidth: labels.length * MIN_POINT_WIDTH }}
      >
        <LineChart data={data} margin={{ top: 24, right: 12, left: 0, bottom: 4 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="index"
            tickLine={false}
            axisLine={false}
            interval={0}
            height={28}
            padding={{ left: 36, right: 36 }}
            tick={({ x, y, payload }) => (
              <text x={x} y={Number(y) + 10} textAnchor="middle" fontSize={12} fill="var(--text-secondary)">
                <title>{labels[Number(payload.value)] ?? ""}</title>
                {axisLabels[Number(payload.value)] ?? ""}
              </text>
            )}
          />
          <YAxis type="number" domain={[0, 5]} ticks={TICKS} width={24} tickLine={false} axisLine={false} />
          {series.map((item) => (
            <Line
              key={item.key}
              type="linear"
              dataKey={item.key}
              stroke={item.color}
              strokeWidth={2}
              strokeDasharray={item.dashed ? "6 4" : undefined}
              connectNulls={false}
              isAnimationActive={false}
              dot={({ cx, cy, index, value }) =>
                value == null ? (
                  <g key={index} />
                ) : (
                  <circle
                    key={index}
                    cx={cx}
                    cy={cy}
                    r={index in highlights ? 8 : 4.5}
                    fill={highlights[index] ?? item.color}
                    stroke="var(--bg-surface)"
                    strokeWidth={2}
                  />
                )
              }
            >
              <LabelList
                dataKey={item.key}
                content={({ x, y, value, index }) =>
                  typeof value !== "number" || index === undefined ? null : (
                    <text
                      x={Number(x)}
                      y={Number(y) + (isLower(item, index) ? 22 : -13)}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={600}
                      fill="var(--text-primary)"
                    >
                      {formatScore(value)}
                    </text>
                  )
                }
              />
            </Line>
          ))}
        </LineChart>
      </ChartContainer>
    </div>
  );
}
