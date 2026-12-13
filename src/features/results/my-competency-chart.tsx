"use client";

// US 3.3.1 (T3.3.1-1, AC1) – the participant's competency scores as a chart.
// The same numbers are in the table under it, so the chart is one image for
// screen readers (role="img"). Design rules section 7: horizontal bars, fixed
// colours per source, legend on top, the value next to every bar, 0–5 axis.
// There is no tooltip on purpose: every value is already written on the chart,
// and a missing (hidden) score must not appear anywhere.

import { Bar, BarChart, CartesianGrid, Rectangle, XAxis, YAxis } from "recharts";
import type { BarShapeProps } from "recharts";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import { formatScore, RELATIONS, type Relation } from "./calculate-results";
import type { CompetencyChartRow } from "./my-competency-chart-data";
import { RELATION_LABELS } from "./load-results";

// Design rules section 7: bar 12px, end radius 4px, 3px between bars, 14px between groups.
const BAR_SIZE = 12;
const BAR_RADIUS: [number, number, number, number] = [0, 4, 4, 0];
const BAR_GAP = 3;
const GROUP_GAP = 14;
const GROUP_HEIGHT = RELATIONS.length * BAR_SIZE + (RELATIONS.length - 1) * BAR_GAP + GROUP_GAP;
/** Room for the legend on top and the score axis at the bottom. */
const CHART_EXTRA_HEIGHT = 80;
const SCORE_TICKS = [0, 1, 2, 3, 4, 5];

const chartConfig = {
  self: { label: RELATION_LABELS.self, color: "var(--chart-self)" },
  teammate: { label: RELATION_LABELS.teammate, color: "var(--chart-peer)" },
  // TODO(US-3.3.1): mentor grafik rengi tasarım kuralında tanımlı değil. Until it
  // is, mentor uses --chart-lead filled; program team uses it as an outline.
  mentor: { label: RELATION_LABELS.mentor, color: "var(--chart-lead)" },
  program_team: {
    label: RELATION_LABELS.program_team,
    color: "var(--chart-lead)",
    icon: ProgramTeamLegendIcon,
  },
} satisfies Record<Relation, ChartConfig[string]>;

/**
 * Legend mark for the program team: the same dashed outline and see-through
 * fill as its bars, so it is not the same grey square as mentor.
 */
function ProgramTeamLegendIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <rect
        x="0.75"
        y="0.75"
        width="10.5"
        height="10.5"
        rx="2"
        fill="var(--chart-lead)"
        fillOpacity={0.25}
        stroke="var(--chart-lead)"
        strokeWidth={1.5}
        strokeDasharray="3 2"
      />
    </svg>
  );
}

/** A chart row in the shape recharts reads: one numeric key per relation. */
type ChartDatum = Record<Relation, number | null> & {
  name: string;
  row: CompetencyChartRow;
};

export function MyCompetencyChart({ rows }: { rows: readonly CompetencyChartRow[] }) {
  const data: ChartDatum[] = rows.map((row) => ({
    name: row.name,
    row,
    ...row.scores,
    // A peer cell without enough responses gets a zero-length bar, only so the
    // "Yeterli yanıt yok" text has a place. Its score is never in the data.
    teammate: row.statuses.teammate === "insufficient_responses" ? 0 : row.scores.teammate,
  }));

  const height = rows.length * GROUP_HEIGHT + CHART_EXTRA_HEIGHT;

  return (
    <ChartContainer
      config={chartConfig}
      role="img"
      aria-label="Yetkinlik puanları grafiği; ayrıntılar aşağıdaki tabloda"
      className="aspect-auto w-full"
      style={{ height }}
    >
      <BarChart
        data={data}
        layout="vertical"
        barGap={BAR_GAP}
        barCategoryGap={GROUP_GAP}
        margin={{ top: 0, right: 48, bottom: 0, left: 0 }}
        accessibilityLayer={false}
      >
        <CartesianGrid horizontal={false} />
        <XAxis
          type="number"
          domain={[0, 5]}
          ticks={SCORE_TICKS}
          allowDataOverflow={false}
          tickFormatter={(value: number) => String(value)}
        />
        <YAxis type="category" dataKey="name" width={160} tickLine={false} axisLine={false} />
        <ChartLegend
          verticalAlign="top"
          // Same order as the table (RELATIONS); recharts sorts by name by default.
          itemSorter={(item) => RELATIONS.indexOf(item.dataKey as Relation)}
          content={<ChartLegendContent verticalAlign="top" />}
        />
        {RELATIONS.map((relation) => (
          <Bar
            key={relation}
            dataKey={relation}
            name={relation}
            fill={`var(--color-${relation})`}
            barSize={BAR_SIZE}
            isAnimationActive={false}
            shape={(props: BarShapeProps) => <RelationBar relation={relation} {...props} />}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}

/** Draws one bar with its value next to it, or the "Yeterli yanıt yok" note. */
function RelationBar({ relation, ...props }: BarShapeProps & { relation: Relation }) {
  const row = (props.payload as ChartDatum | undefined)?.row;
  if (!row) return null;

  const x = Number(props.x ?? 0);
  const y = Number(props.y ?? 0);
  const width = Number(props.width ?? 0);
  const height = Number(props.height ?? 0);
  const textY = y + height / 2;

  if (row.statuses[relation] === "insufficient_responses") {
    return (
      <text
        x={x + 4}
        y={textY}
        dominantBaseline="central"
        fontSize={12}
        fill="var(--text-secondary)"
      >
        {SYSTEM_MESSAGES.insufficientResponses}
      </text>
    );
  }

  const score = row.scores[relation];
  if (score === null) return null;

  const isProgramTeam = relation === "program_team";
  return (
    <g>
      <Rectangle
        x={x}
        y={y}
        width={width}
        height={height}
        radius={BAR_RADIUS}
        fill={`var(--color-${relation})`}
        // Program team: outline with a dashed edge and see-through fill, so it
        // is told apart from the dark peer bar without colour (section 7).
        fillOpacity={isProgramTeam ? 0.25 : 1}
        stroke={isProgramTeam ? `var(--color-${relation})` : undefined}
        strokeWidth={isProgramTeam ? 1.5 : undefined}
        strokeDasharray={isProgramTeam ? "3 2" : undefined}
      />
      <text
        x={x + width + 6}
        y={textY}
        dominantBaseline="central"
        fontSize={12}
        fill="var(--text-primary)"
        className="tabular-nums"
      >
        {formatScore(score)}
      </text>
    </g>
  );
}
