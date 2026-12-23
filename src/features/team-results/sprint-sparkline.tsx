"use client";

// Sprint sütunundaki mini alan grafiği (086, CU-z8r3febjb0): son en fazla dört dönemin genel puanı. Yükselişte yeşil,
// düşüşte kırmızı çizgi ve aşağı doğru solan dolgu. Önceki dönem noktası içi boş daire (altında küçük gri değer), son
// nokta dolu daire (üstünde kalın değer); önceki noktadan son ay hizasına kesikli yatay çizgi farkı gösterir. Y ekseni
// çizilmez, her grafik kendi değer aralığına yakınlaştırılır. Hesap yok; noktalar sunucudan hazır gelir.
import { useId, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  ReferenceLine,
  XAxis,
  YAxis,
  type DotItemDotProps,
  type XAxisTickContentProps,
} from "recharts";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";

import { formatScore, type SprintColumn } from "./results-overview";

const SPARKLINE_HEIGHT = 120;

type SparkTrend = SprintColumn["trend"];
type SparkPoint = SprintColumn["points"][number];

/** Çizgi ve dolgu rengi: yükselişte yeşil, düşüşte kırmızı, diğerinde gri (token'lar, ham hex yok). */
export function sparklineColor(trend: SparkTrend): string {
  if (trend === "up") return "var(--status-success-fg)";
  if (trend === "down") return "var(--status-error-fg)";
  return "var(--text-secondary)";
}

/**
 * Sütunun kendi aralığına yakınlaştırılmış y ekseni. Altta önceki değerin yazısına, üstte son değerin yazısına yer
 * kalsın diye pay bırakılır; değerler eşitse en az 0,1'lik pencere açılır.
 */
export function sparklineDomain(values: readonly number[]): [number, number] {
  if (values.length === 0) return [0, 5];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(high - low, 0.1);
  return [low - span * 0.9, high + span * 0.35];
}

/** Ekran okuyucu metni: "Genel puan seyri: Eyl 4,02, Eki 4,05, Kas 4,05, Ara 4,19". */
export function sparklineDescription(points: readonly SparkPoint[]): string {
  const parts = points.map((point) => `${point.label} ${point.value === null ? "puan yok" : formatScore(point.value)}`);
  return `Genel puan seyri: ${parts.join(", ") || "puan yok"}`;
}

function lastValueIndex(points: readonly SparkPoint[]): number {
  for (let index = points.length - 1; index >= 0; index -= 1) if (points[index]?.value !== null) return index;
  return -1;
}

/**
 * Hook'suz gövde: Recharts öğe ağacını döndürür (testler ağacı doğrudan inceler; sunucu render'ında Recharts SVG
 * çizmez). gradientId sayfada tekil olmalı.
 */
export function SprintSparklineBody({
  points,
  previousIndex,
  trend,
  gradientId,
}: {
  points: readonly SparkPoint[];
  previousIndex: number | null;
  trend: SparkTrend;
  gradientId: string;
}) {
  const color = sparklineColor(trend);
  const data = points.map((point, index) => ({ i: index, label: point.label, value: point.value }));
  const values = points.flatMap((point) => (point.value === null ? [] : [point.value]));
  const lastIndex = lastValueIndex(points);
  const previous = previousIndex !== null ? (points[previousIndex]?.value ?? null) : null;
  const showGuide = previousIndex !== null && previous !== null && lastIndex > previousIndex;

  const renderDot = (dot: DotItemDotProps): ReactNode => {
    const { cx, cy, index } = dot;
    // An area dot's value is the pair [base, value].
    const value: unknown = Array.isArray(dot.value) ? dot.value[1] : dot.value;
    if (typeof cx !== "number" || typeof cy !== "number" || typeof value !== "number") return <g key={`dot-${index}`} />;
    if (index === lastIndex) {
      return (
        <g key={`dot-${index}`} data-spark="last">
          <circle cx={cx} cy={cy} r={4.5} style={{ fill: color }} />
          <text
            x={cx}
            y={cy - 10}
            textAnchor="middle"
            className="text-xs font-bold tabular-nums"
            style={{ fill: "var(--text-primary)" }}
          >
            {formatScore(value)}
          </text>
        </g>
      );
    }
    if (index === previousIndex) {
      return (
        <g key={`dot-${index}`} data-spark="previous">
          <circle cx={cx} cy={cy} r={4} strokeWidth={2} style={{ fill: "var(--bg-surface)", stroke: color }} />
          <text
            x={cx}
            y={cy + 17}
            textAnchor="middle"
            className="text-[11px] tabular-nums"
            style={{ fill: "var(--text-secondary)" }}
          >
            {formatScore(value)}
          </text>
        </g>
      );
    }
    return <g key={`dot-${index}`} />;
  };

  const renderTick = ({ x, y, payload }: XAxisTickContentProps): ReactNode => {
    const index = typeof payload.value === "number" ? payload.value : Number(payload.value);
    const isLast = index === points.length - 1;
    return (
      <text
        x={Number(x)}
        y={Number(y) + 4}
        textAnchor="middle"
        dominantBaseline="hanging"
        className={isLast ? "text-xs font-bold" : "text-xs"}
        style={{ fill: isLast ? "var(--text-primary)" : "var(--text-secondary)" }}
      >
        {points[index]?.label ?? ""}
      </text>
    );
  };

  return (
    <AreaChart data={data} margin={{ top: 22, right: 6, bottom: 0, left: 6 }} accessibilityLayer={false}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: color, stopOpacity: 0.3 }} />
          <stop offset="100%" style={{ stopColor: color, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <XAxis
        dataKey="i"
        type="category"
        tickLine={false}
        axisLine={false}
        interval={0}
        height={22}
        padding={{ left: 32, right: 32 }}
        tick={renderTick}
      />
      <YAxis hide type="number" domain={sparklineDomain(values)} allowDataOverflow />
      {showGuide && (
        <ReferenceLine
          segment={[
            { x: previousIndex, y: previous },
            { x: lastIndex, y: previous },
          ]}
          stroke="var(--text-secondary)"
          strokeDasharray="3 3"
          strokeWidth={1}
          ifOverflow="visible"
        />
      )}
      <Area
        type="linear"
        dataKey="value"
        baseValue="dataMin"
        stroke={color}
        strokeWidth={2}
        fill={`url(#${gradientId})`}
        dot={renderDot}
        activeDot={false}
        connectNulls={false}
        isAnimationActive={false}
      />
    </AreaChart>
  );
}

export function SprintSparkline({
  points,
  previousIndex,
  trend,
}: {
  points: readonly SparkPoint[];
  previousIndex: number | null;
  trend: SparkTrend;
}) {
  const gradientId = `spark-${useId().replace(/:/g, "")}`;
  const config = { value: { label: "Genel puan", color: sparklineColor(trend) } } satisfies ChartConfig;
  return (
    <ChartContainer
      config={config}
      role="img"
      aria-label={sparklineDescription(points)}
      className="pointer-events-none aspect-auto w-full"
      style={{ height: SPARKLINE_HEIGHT }}
    >
      <SprintSparklineBody points={points} previousIndex={previousIndex} trend={trend} gradientId={gradientId} />
    </ChartContainer>
  );
}
