"use client";

// Efe (22 Ara, UI/UX revizesi "Genel bakış"): the overview's charts. Recharts through the
// project's ChartContainer, colours from the theme tokens (amber = completed, soft amber =
// remaining). No tooltip: every value the chart shows is also written as text or in the table.
// Efe (23 Ara): on first load the areas rise from their base and the team rings fill from 0, one
// team a little after the other (CSS animations in globals.css, `overview-*`; none with
// prefers-reduced-motion). The DOM and the accessible names always hold the final values.
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";

import type { CumulativePoint, TeamBar } from "./team-overview-data";

const config = {
  total: { label: "Tamamlanan", color: "var(--accent-default)" },
} satisfies ChartConfig;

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

/** Delay between two teams' rings as they fill (ms; Efe 23 Ara: ~150). */
export const RING_STAGGER_MS = 150;
/** One ring's fill time (ms); globals.css `.overview-ring` uses the same. */
export const RING_FILL_MS = 1500;

const VIEW = 240;
const CENTER = VIEW / 2;
const OUTER = 112;
const INNER = 34;
/** Three quarters of a circle: from 12 o'clock clockwise to 9 o'clock; the top-left quarter holds the labels. */
const SWEEP = 270;

/**
 * Efe (23 Ara): every ring its own colour, only existing theme tokens (defined for light and dark).
 * Close tones sit far apart (amber, blue, green, red first); more than eight teams repeat the list.
 */
/**
 * Efe (23 Ara): the ring colours are the dark theme's in both themes (softer than the light theme's
 * status colours). Only the coloured arcs and the legend squares get the `.dark` token scope, so the
 * colours come from the existing .dark values (no new token or hex); the track, the percent labels
 * and the legend text keep the page's own theme and stay readable.
 */
export const RING_COLOR_SCOPE = "dark";

// Eight distinct colours, each visible on the cream (light) and the dark card (dark theme values,
// >= 2.2:1 on both). Not --chart-peer (almost white in .dark), --status-warning-fg (= the accent in
// .dark) or --chart-self (almost the accent).
export const RING_COLORS = [
  "var(--accent-default)",
  "var(--status-info-fg)",
  "var(--status-success-fg)",
  "var(--status-error-fg)",
  "var(--type-technical)",
  "var(--type-peer)",
  "var(--chart-lead)",
  "var(--type-self)",
] as const;

export type Ring = {
  name: string;
  completed: number;
  assigned: number;
  percent: number | null;
  radius: number;
  thickness: number;
  color: (typeof RING_COLORS)[number];
  /** Rate on the 0–100 path length; 0 when the team has no tasks. */
  length: number;
  delayMs: number;
};

/**
 * "Ekiplerin görevleri" as nested rings (Efe, 23 Ara): one ring per team, highest rate outermost so
 * the rings step inwards; the rest of each ring is a neutral track. Thickness adapts to 1–8 teams.
 */
export function teamRings(bars: readonly TeamBar[]): Ring[] {
  const sorted = [...bars].sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1) || a.name.localeCompare(b.name, "tr"));
  const count = Math.max(1, sorted.length);
  const step = Math.min(22, (OUTER - INNER) / count);
  const thickness = Math.max(4, Math.round(step * 0.72));
  return sorted.map((bar, index) => ({
    name: bar.name,
    completed: bar.completed,
    assigned: bar.completed + bar.remaining,
    percent: bar.percent,
    radius: OUTER - thickness / 2 - index * step,
    thickness,
    color: RING_COLORS[index % RING_COLORS.length],
    length: Math.max(0, Math.min(100, bar.percent ?? 0)),
    delayMs: index * RING_STAGGER_MS,
  }));
}

/** SVG path of the three-quarter arc of radius r (pathLength 100 gives the rate as dash length). */
function arcPath(radius: number): string {
  const end = ((SWEEP - 90) * Math.PI) / 180;
  const x = CENTER + radius * Math.cos(end);
  const y = CENTER + radius * Math.sin(end);
  return `M ${CENTER} ${CENTER - radius} A ${radius} ${radius} 0 1 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
}

/** "Ekiplerin görevleri": each team's completion rate as a ring, names and counts in the legend. */
export function TeamTasksChart({ bars }: { bars: readonly TeamBar[] }) {
  if (bars.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Bu seçimde ekip yok.</p>;
  }
  const rings = teamRings(bars);
  const labelsAt = RING_FILL_MS + (rings.length - 1) * RING_STAGGER_MS;
  const fontSize = Math.min(12, Math.max(8, rings[0].thickness + 2));
  const description = rings
    .map((ring) => `${ring.name} ${ring.percent === null ? "görev yok" : `%${ring.percent}`}, ${ring.completed}/${ring.assigned}`)
    .join("; ");
  return (
    <div className="flex flex-col items-center gap-4">
      <svg
        viewBox={`0 0 ${VIEW} ${VIEW}`}
        role="img"
        aria-label={`Ekiplerin tamamlanma oranı: ${description}`}
        className="w-full max-w-[17rem]"
      >
        {rings.map((ring) => (
          <g key={ring.name}>
            <title>{`${ring.name}: ${ring.completed}/${ring.assigned} görev`}</title>
            <path
              d={arcPath(ring.radius)}
              pathLength={100}
              fill="none"
              stroke="var(--bg-muted)"
              strokeWidth={ring.thickness}
              strokeLinecap="round"
            />
            {ring.length > 0 && (
              <path
                d={arcPath(ring.radius)}
                pathLength={100}
                fill="none"
                stroke={ring.color}
                strokeWidth={ring.thickness}
                strokeLinecap="round"
                strokeDasharray={`${ring.length} 100`}
                className={`${RING_COLOR_SCOPE} overview-ring`}
                data-ring=""
                style={{ animationDelay: `${ring.delayMs}ms` }}
              />
            )}
            <text
              x={CENTER - ring.thickness}
              y={CENTER - ring.radius}
              textAnchor="end"
              dominantBaseline="central"
              fontSize={fontSize}
              className="overview-ring-label fill-[var(--text-primary)] font-semibold tabular-nums"
              style={{ animationDelay: `${labelsAt}ms` }}
            >
              {ring.percent === null ? "—" : `%${ring.percent}`}
            </text>
          </g>
        ))}
      </svg>
      <ul className="grid w-full max-w-sm gap-1.5 text-sm" aria-hidden="true">
        {rings.map((ring) => (
          <li key={ring.name} className="flex min-w-0 items-center gap-2">
            <span className={`${RING_COLOR_SCOPE} size-3 shrink-0 rounded-sm`} style={{ background: ring.color }} />
            <span className="min-w-0 truncate">{ring.name}</span>
            <span className="ml-auto shrink-0 text-[var(--text-secondary)] tabular-nums">
              {ring.completed}/{ring.assigned}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
