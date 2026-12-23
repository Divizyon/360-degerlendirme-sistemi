"use client";

// Sprint detayındaki büyük kartın sağ sütunu (088): sprintin son dönemlerdeki genel puanı. Turuncu çizgi, aşağı doğru
// solan turuncu dolgu; her noktada değer etiketi, son nokta büyük ve kalın. X ekseninde ay adları, son ay kalın. Y ekseni
// çizilmez, grafik kendi değer aralığına yakınlaştırılır. Hesap yok; noktalar modelden hazır gelir.
import { useId, type ReactNode } from "react";
import { Area, AreaChart, XAxis, YAxis, type DotItemDotProps, type XAxisTickContentProps } from "recharts";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { formatScore } from "@/features/team-results/results-overview";

import type { SprintDetailTrendPoint } from "./model";

export const TREND_CHART_HEIGHT = 220;
export const TREND_COLOR = "var(--accent-default)";

/** Grafiğin y aralığı: altta dolguya, üstte değer etiketine pay bırakılır; değerler eşitse en az 0,1'lik pencere. */
export function trendDomain(values: readonly number[]): [number, number] {
  if (values.length === 0) return [0, 5];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(high - low, 0.1);
  return [Math.max(0, low - span * 0.8), Math.min(5, high + span * 0.45)];
}

/** Ekran okuyucu metni: "Genel puan seyri: Eylül 4,08, Ekim 4,12, Kasım 4,20, Aralık 4,31". */
export function trendDescription(points: readonly SprintDetailTrendPoint[]): string {
  const parts = points.map((point) => `${point.label} ${point.value === null ? "puan yok" : formatScore(point.value)}`);
  return `Genel puan seyri: ${parts.join(", ") || "puan yok"}`;
}

function lastValueIndex(points: readonly SprintDetailTrendPoint[]): number {
  for (let index = points.length - 1; index >= 0; index -= 1) if (points[index]?.value !== null) return index;
  return -1;
}

/**
 * Hook'suz gövde: Recharts öğe ağacını döndürür (testler ağacı doğrudan inceler; sunucu render'ında Recharts SVG
 * çizmez). gradientId sayfada tekil olmalı.
 */
export function TrendChartBody({
  points,
  gradientId,
}: {
  points: readonly SprintDetailTrendPoint[];
  gradientId: string;
}) {
  const data = points.map((point, index) => ({ i: index, label: point.label, value: point.value }));
  const values = points.flatMap((point) => (point.value === null ? [] : [point.value]));
  const lastIndex = lastValueIndex(points);

  const renderDot = ({ cx, cy, index, value }: DotItemDotProps): ReactNode => {
    if (typeof cx !== "number" || typeof cy !== "number" || typeof value !== "number") return <g key={`dot-${index}`} />;
    const isLast = index === lastIndex;
    return (
      <g key={`dot-${index}`} data-trend-dot={isLast ? "last" : "point"}>
        <circle
          cx={cx}
          cy={cy}
          r={isLast ? 6 : 4}
          strokeWidth={2}
          style={isLast ? { fill: TREND_COLOR, stroke: "var(--bg-surface)" } : { fill: "var(--bg-surface)", stroke: TREND_COLOR }}
        />
        <text
          x={cx}
          y={cy - (isLast ? 14 : 11)}
          textAnchor="middle"
          className={isLast ? "text-base font-bold tabular-nums" : "text-xs font-semibold tabular-nums"}
          style={{ fill: isLast ? "var(--text-primary)" : "var(--text-secondary)" }}
        >
          {formatScore(value)}
        </text>
      </g>
    );
  };

  const renderTick = ({ x, y, payload }: XAxisTickContentProps): ReactNode => {
    const index = typeof payload.value === "number" ? payload.value : Number(payload.value);
    const isLast = index === points.length - 1;
    return (
      <text
        x={Number(x)}
        y={Number(y) + 6}
        textAnchor="middle"
        dominantBaseline="hanging"
        className={isLast ? "text-sm font-bold" : "text-sm"}
        style={{ fill: isLast ? "var(--text-primary)" : "var(--text-secondary)" }}
      >
        {points[index]?.label ?? ""}
      </text>
    );
  };

  return (
    <AreaChart data={data} margin={{ top: 30, right: 12, bottom: 0, left: 12 }} accessibilityLayer={false}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: TREND_COLOR, stopOpacity: 0.35 }} />
          <stop offset="100%" style={{ stopColor: TREND_COLOR, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <XAxis
        dataKey="i"
        type="category"
        tickLine={false}
        axisLine={false}
        interval={0}
        height={28}
        padding={{ left: 24, right: 24 }}
        tick={renderTick}
      />
      <YAxis hide type="number" domain={trendDomain(values)} allowDataOverflow />
      <Area
        type="monotone"
        dataKey="value"
        baseValue="dataMin"
        stroke={TREND_COLOR}
        strokeWidth={2.5}
        fill={`url(#${gradientId})`}
        dot={renderDot}
        activeDot={false}
        connectNulls={false}
        isAnimationActive={false}
      />
    </AreaChart>
  );
}

export function TrendChart({ points }: { points: readonly SprintDetailTrendPoint[] }) {
  const gradientId = `sprint-trend-${useId().replace(/:/g, "")}`;
  const config = { value: { label: "Genel puan", color: TREND_COLOR } } satisfies ChartConfig;
  return (
    <ChartContainer
      config={config}
      role="img"
      aria-label={trendDescription(points)}
      className="pointer-events-none aspect-auto w-full"
      style={{ height: TREND_CHART_HEIGHT }}
    >
      <TrendChartBody points={points} gradientId={gradientId} />
    </ChartContainer>
  );
}
