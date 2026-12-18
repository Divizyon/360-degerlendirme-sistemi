"use client";

// BUGRA-UI-01 – the overall period score across the participant's published
// periods (newest MAX_TREND_PERIODS). Design rules section 7: one series in
// --chart-single, 0–5 axis not cut, the value written at every point, no
// tooltip. A hidden or missing score is a gap in the line, never 0; the
// periods without a score are listed under the chart in words.

import { CartesianGrid, LabelList, Line, LineChart, XAxis, YAxis } from "recharts";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";

import { formatScore } from "./calculate-results";
import type { OverallTrendPoint } from "./comparison-overview";

const SCORE_TICKS = [0, 1, 2, 3, 4, 5];
const CHART_HEIGHT = 240;

const config = {
  score: { label: "Genel puan", color: "var(--chart-single)" },
} satisfies ChartConfig;

export function OverallTrendChart({ points }: { points: readonly OverallTrendPoint[] }) {
  const data = points.map((point) => ({ name: point.title, score: point.score }));
  const scored = points.filter((point) => point.score !== null);
  const description = scored
    .map((point) => `${point.title} ${formatScore(point.score ?? 0)}`)
    .join(", ");

  return (
    <ChartContainer
      config={config}
      role="img"
      aria-label={`Dönemlere göre genel puan grafiği: ${description || "puan yok"}`}
      className="aspect-auto w-full"
      style={{ height: CHART_HEIGHT }}
    >
      <LineChart
        data={data}
        margin={{ top: 24, right: 24, left: 0, bottom: 4 }}
        accessibilityLayer={false}
      >
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} tickMargin={10} />
        <YAxis
          type="number"
          domain={[0, 5]}
          ticks={SCORE_TICKS}
          tickFormatter={(value: number) => formatScore(value)}
          width={36}
          tickLine={false}
          axisLine={false}
        />
        <Line
          type="linear"
          dataKey="score"
          stroke="var(--color-score)"
          strokeWidth={2}
          dot={{ r: 4, fill: "var(--bg-surface)", strokeWidth: 2 }}
          connectNulls={false}
          isAnimationActive={false}
        >
          <LabelList
            dataKey="score"
            position="top"
            offset={10}
            className="fill-[var(--text-primary)] text-xs font-semibold tabular-nums"
            formatter={(value: unknown) => (typeof value === "number" ? formatScore(value) : "")}
          />
        </Line>
      </LineChart>
    </ChartContainer>
  );
}
