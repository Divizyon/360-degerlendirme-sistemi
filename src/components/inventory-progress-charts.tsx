"use client";

// US 9.2.2: envanter gelişimi grafikleri.
// US 9.2.1 ile ortak; katılımcı ve mentor ekranı kullanır. Aynı sayılar her grafiğin altındaki
// tabloda da var, bu yüzden grafik ekran okuyucuya tek bir görsel olarak sunulur.
// Tasarım kuralları §7: yatay sütun, legend üstte, her sütunun yanında değer,
// 0–5 ekseni, ipucu (tooltip) yok.
// Başlangıç/bitiş tek renkle (--chart-single) gösterilir; başlangıç saydam ve kenarlı,
// bitiş dolu (Sonuçlarım > Gelişim grafiğindeki dönem ayrımıyla aynı yöntem).
import { Bar, BarChart, CartesianGrid, Rectangle, ReferenceLine, XAxis, YAxis } from "recharts";
import type { BarShapeProps } from "recharts";

import { ChartContainer, ChartLegend, ChartLegendContent, type ChartConfig } from "@/components/ui/chart";
import { formatScore } from "@/features/results/calculate-results";

import { formatGap, gapDirection } from "@/features/mentor-inventory-progress/inventory-progress";

const BAR_SIZE = 12;
const BAR_GAP = 3;
const GROUP_GAP = 14;
const SCORE_TICKS = [0, 1, 2, 3, 4, 5];
const COLOR = "var(--chart-single)";

const PAIR_STYLE = {
  baseline: { fill: COLOR, fillOpacity: 0.3, stroke: COLOR, strokeWidth: 1.5 },
  end: { fill: COLOR, fillOpacity: 1, stroke: COLOR, strokeWidth: 1.5 },
} as const;

type PairKey = keyof typeof PAIR_STYLE;

function LegendIcon({ kind }: { kind: PairKey }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3 shrink-0">
      <rect x="0.75" y="0.75" width="10.5" height="10.5" rx="2" {...PAIR_STYLE[kind]} />
    </svg>
  );
}

const PAIR_CONFIG: ChartConfig = {
  baseline: { label: "Başlangıç", color: COLOR, icon: () => <LegendIcon kind="baseline" /> },
  end: { label: "Bitiş", color: COLOR, icon: () => <LegendIcon kind="end" /> },
};

export type PairChartRow = { name: string; baseline: number | null; end: number | null };

/** Bölüm başına başlangıç ve bitiş puanı. Puanı olmayan sütun "Sonuç yok" yazar. */
export function ScorePairChart({
  rows,
  label,
  categoryWidth = 150,
}: {
  rows: readonly PairChartRow[];
  label: string;
  categoryWidth?: number;
}) {
  const data = rows.map((row) => ({ name: row.name, row, baseline: row.baseline ?? 0, end: row.end ?? 0 }));
  const groupHeight = 2 * BAR_SIZE + BAR_GAP + GROUP_GAP;

  return (
    <ChartContainer
      config={PAIR_CONFIG}
      role="img"
      aria-label={label}
      className="aspect-auto w-full"
      style={{ height: rows.length * groupHeight + 72 }}
    >
      <BarChart
        data={data}
        layout="vertical"
        barGap={BAR_GAP}
        barCategoryGap={GROUP_GAP}
        margin={{ top: 0, right: 56, bottom: 0, left: 0 }}
        accessibilityLayer={false}
      >
        <CartesianGrid horizontal={false} />
        <XAxis type="number" domain={[0, 5]} ticks={SCORE_TICKS} allowDataOverflow={false} />
        <YAxis type="category" dataKey="name" width={categoryWidth} tickLine={false} axisLine={false} />
        <ChartLegend
          verticalAlign="top"
          itemSorter={(item) => (item.dataKey === "baseline" ? 0 : 1)}
          content={<ChartLegendContent verticalAlign="top" />}
        />
        {(["baseline", "end"] as const).map((kind) => (
          <Bar
            key={kind}
            dataKey={kind}
            name={kind}
            fill={COLOR}
            barSize={BAR_SIZE}
            isAnimationActive={false}
            shape={(props: BarShapeProps) => <PairBar {...props} kind={kind} />}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}

function PairBar({ kind, ...props }: BarShapeProps & { kind: PairKey }) {
  const row = (props.payload as { row?: PairChartRow } | undefined)?.row;
  if (!row) return null;
  const score = row[kind];
  const x = Number(props.x ?? 0);
  const y = Number(props.y ?? 0);
  const width = Number(props.width ?? 0);
  const height = Number(props.height ?? 0);
  const textY = y + height / 2;

  if (score === null) {
    return (
      <text x={x + 4} y={textY} dominantBaseline="central" fontSize={12} fill="var(--text-secondary)">
        Sonuç yok
      </text>
    );
  }

  return (
    <g>
      <Rectangle x={x} y={y} width={width} height={height} radius={[0, 4, 4, 0]} {...PAIR_STYLE[kind]} />
      <text
        x={x + width + 6}
        y={textY}
        dominantBaseline="central"
        fontSize={12}
        fontWeight={kind === "end" ? 600 : 400}
        fill={kind === "end" ? "var(--text-primary)" : "var(--text-secondary)"}
        className="tabular-nums"
      >
        {formatScore(score)}
      </text>
    </g>
  );
}

const GAP_CONFIG: ChartConfig = { gap: { label: "Fark (bitiş − başlangıç)", color: COLOR } };

export type GapChartRow = { name: string; gap: number };

/** Fark ekseninin yarı genişliği: ±2, aşan fark varsa ±4. */
export function gapAxisLimit(rows: readonly GapChartRow[]): number {
  return rows.some((row) => Math.abs(row.gap) > 2) ? 4 : 2;
}

/** Üyelerin bir bölümdeki farkı; sıfır ortada, artış sağa, düşüş sola. */
export function GapChart({ rows, label }: { rows: readonly GapChartRow[]; label: string }) {
  const limit = gapAxisLimit(rows);
  const ticks = limit === 2 ? [-2, -1, 0, 1, 2] : [-4, -2, 0, 2, 4];
  const data = rows.map((row) => ({ name: row.name, gap: row.gap }));

  return (
    <ChartContainer
      config={GAP_CONFIG}
      role="img"
      aria-label={label}
      className="aspect-auto w-full"
      style={{ height: rows.length * (BAR_SIZE + 2 * GROUP_GAP) + 48 }}
    >
      <BarChart
        data={data}
        layout="vertical"
        barCategoryGap={GROUP_GAP}
        margin={{ top: 8, right: 64, bottom: 0, left: 64 }}
        accessibilityLayer={false}
      >
        <CartesianGrid horizontal={false} />
        <XAxis
          type="number"
          domain={[-limit, limit]}
          ticks={ticks}
          tickFormatter={(value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0")}
          allowDataOverflow={false}
        />
        <YAxis type="category" dataKey="name" width={150} tickLine={false} axisLine={false} />
        <ReferenceLine x={0} stroke="var(--border-strong)" />
        <Bar
          dataKey="gap"
          barSize={BAR_SIZE}
          isAnimationActive={false}
          shape={(props: BarShapeProps) => <GapBar {...props} />}
        />
      </BarChart>
    </ChartContainer>
  );
}

const DIRECTION_COLOR = {
  up: "var(--status-success-fg)",
  down: "var(--status-error-fg)",
  same: "var(--text-secondary)",
} as const;

const DIRECTION_ARROW = { up: " ↑", down: " ↓", same: "" } as const;

function GapBar(props: BarShapeProps) {
  const gap = Number((props.payload as { gap?: number } | undefined)?.gap ?? 0);
  const direction = gapDirection(gap);
  // recharts gives a negative width for bars left of zero.
  const rawX = Number(props.x ?? 0);
  const rawWidth = Number(props.width ?? 0);
  const x = rawWidth < 0 ? rawX + rawWidth : rawX;
  const width = Math.abs(rawWidth);
  const y = Number(props.y ?? 0);
  const height = Number(props.height ?? 0);
  const isNegative = gap < 0;
  const radius: [number, number, number, number] = isNegative ? [4, 0, 0, 4] : [0, 4, 4, 0];

  return (
    <g>
      {width > 0 && (
        <Rectangle x={x} y={y} width={width} height={height} radius={radius} fill={DIRECTION_COLOR[direction]} />
      )}
      <text
        x={isNegative ? x - 6 : x + width + 6}
        y={y + height / 2}
        dominantBaseline="central"
        textAnchor={isNegative ? "end" : "start"}
        fontSize={12}
        fontWeight={600}
        fill={DIRECTION_COLOR[direction]}
        className="tabular-nums"
      >
        {formatGap(gap)}
        {DIRECTION_ARROW[direction]}
      </text>
    </g>
  );
}
