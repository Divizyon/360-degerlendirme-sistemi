"use client";

// Efe (22 Ara, UI/UX revizesi "Genel bakış"): the overview's charts. Recharts through the
// project's ChartContainer, colours from the theme tokens (amber = completed, soft amber =
// remaining). No tooltip: every value the chart shows is also written as text or in the table.
// Efe (23 Ara): on first load the areas rise from their base and the team bars rise from 0, one
// team a little after the other (CSS animations in globals.css, `overview-*`; none with
// prefers-reduced-motion). The DOM and the accessible names always hold the final values.
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Rectangle,
  XAxis,
  YAxis,
  type BarShapeProps,
} from "recharts";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";

import type { CumulativePoint, TeamBar } from "./team-overview-data";

const config = {
  total: { label: "Tamamlanan", color: "var(--accent-default)" },
  completed: { label: "Tamamlanan", color: "var(--accent-default)" },
  remaining: { label: "Kalan", color: "var(--bg-beige)" },
} satisfies ChartConfig;

/** Delay between two teams' bars as they rise (ms). */
export const BAR_STAGGER_MS = 80;

/**
 * One bar segment that rises from the chart's base line. Both segments of a team (completed and
 * remaining) scale around the same base line with the same delay, so the stack rises as one.
 */
export function RisingBar(props: BarShapeProps) {
  const { background, index, x, y, width, height } = props;
  const baseline =
    background && background.y != null && background.height != null ? background.y + background.height : y + height;
  return (
    <g
      className="overview-bar-rise"
      data-rising-bar=""
      style={{ transformOrigin: `${x + width / 2}px ${baseline}px`, animationDelay: `${index * BAR_STAGGER_MS}ms` }}
    >
      <Rectangle {...props} />
    </g>
  );
}

/** Small decorative trend in the "Tamamlanan görev" card; the numbers are next to it. */
export function CompletedSparkline({ points }: { points: readonly CumulativePoint[] }) {
  if (points.length < 2) return null;
  return (
    <ChartContainer config={config} aria-hidden="true" className="overview-area-rise aspect-auto h-14 w-full">
      <AreaChart data={[...points]} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} accessibilityLayer={false}>
        <Area
          type="monotone"
          dataKey="total"
          stroke="var(--color-total)"
          strokeWidth={2}
          fill="var(--accent-subtle)"
          fillOpacity={1}
          isAnimationActive={false}
        />
      </AreaChart>
    </ChartContainer>
  );
}

/** "Tamamlanan görevler": completed tasks to date at the end of each of the last seven days. */
export function CompletedTrendChart({ points }: { points: readonly CumulativePoint[] }) {
  const description = points.map((point) => `${point.day} ${point.total}`).join(", ");
  return (
    <ChartContainer
      config={config}
      role="img"
      aria-label={`Son 7 günde tamamlanan görevler, birikimli: ${description}`}
      className="overview-area-rise aspect-auto h-60 w-full"
    >
      <AreaChart data={[...points]} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} interval={0} tickMargin={8} />
        <YAxis allowDecimals={false} width={40} tickLine={false} axisLine={false} />
        <Area
          type="monotone"
          dataKey="total"
          stroke="var(--color-total)"
          strokeWidth={2}
          fill="var(--accent-subtle)"
          fillOpacity={1}
          isAnimationActive={false}
        />
      </AreaChart>
    </ChartContainer>
  );
}

/** "Ekiplerin görevleri": completed + remaining per team, the rate above each bar. */
export function TeamTasksChart({ bars }: { bars: readonly TeamBar[] }) {
  const description = bars
    .map((bar) => `${bar.name} ${bar.completed} tamamlanan, ${bar.remaining} kalan`)
    .join("; ");
  const data = bars.map((bar) => ({ ...bar, label: bar.percent === null ? "—" : `%${bar.percent}` }));
  return (
    <ChartContainer
      config={config}
      role="img"
      aria-label={`Ekiplerin görevleri: ${description}`}
      className="overview-bars aspect-auto h-64 w-full"
    >
      <BarChart data={data} margin={{ top: 24, right: 8, left: 0, bottom: 0 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} tickMargin={8} />
        <YAxis allowDecimals={false} width={40} tickLine={false} axisLine={false} />
        <Bar
          dataKey="completed"
          stackId="tasks"
          fill="var(--color-completed)"
          maxBarSize={56}
          isAnimationActive={false}
          shape={RisingBar}
        />
        <Bar
          dataKey="remaining"
          stackId="tasks"
          fill="var(--color-remaining)"
          radius={[4, 4, 0, 0]}
          maxBarSize={56}
          isAnimationActive={false}
          shape={RisingBar}
        >
          <LabelList
            dataKey="label"
            position="top"
            offset={8}
            className="fill-[var(--text-primary)] text-xs font-semibold tabular-nums"
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
