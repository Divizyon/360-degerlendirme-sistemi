"use client";

// "Yetkinlik haritası": katılımcının kendine verdiği puanlar ile seçilen ilişkinin puanları aynı örümcek ağı
// grafiğinde. Puanlar sunucuda maskelenmiş gelir; gizli akran puanı burada hiç yoktur. Aynı sayılar yandaki
// tablodadır, bu yüzden grafik ekran okuyucuya tek görsel olarak sunulur.
import { useId, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Chip } from "@/components/ui/chip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import type { Relation } from "./calculate-results";
import { defaultRelation, mapPoint, mapShape, mapTabs, NO_PROGRAM_TEAM_MESSAGE } from "./competency-map";
import {
  PERSPECTIVE_LABELS,
  type PerspectiveRow,
  PerspectiveScore,
  RELATION_COLOR,
} from "./perspective-shared";
import { SELF_GAP_LABELS } from "./self-gap";

const RADIUS = 31;
const LABEL_SCORE = 5.5;
const RING_SCORES = [1, 2, 3, 4, 5];

export function MyCompetencyMap({ rows }: { rows: readonly PerspectiveRow[] }) {
  const tabs = mapTabs(rows);
  const [selected, setSelected] = useState<Relation | null>(() => defaultRelation(rows));
  const shown: Relation[] = selected ? ["self", selected] : ["self"];
  const missingId = useId();
  const programTeamMissing = tabs.some((tab) => tab.relation === "program_team" && !tab.available);

  return (
    <div className="grid items-center gap-8 lg:grid-cols-2">
      <CompetencyMapChart rows={rows} shown={shown} />
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div role="group" aria-label="Kiminle karşılaştırılsın" className="flex flex-wrap gap-x-2 gap-y-3">
            {tabs.map(({ relation, available }) => (
              <Chip
                key={relation}
                selected={relation === selected}
                disabled={!available}
                aria-describedby={available ? undefined : missingId}
                onClick={() => setSelected(relation)}
                className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2"
              >
                {PERSPECTIVE_LABELS[relation]}
              </Chip>
            ))}
          </div>
          {programTeamMissing && (
            <p id={missingId} className="text-sm text-[var(--text-secondary)]">
              {NO_PROGRAM_TEAM_MESSAGE}
            </p>
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="max-sm:px-2">Yetkinlik</TableHead>
              {shown.map((relation) => (
                <TableHead key={relation} numeric className="whitespace-normal max-sm:px-2">
                  <span className="inline-flex items-center gap-2">
                    <LegendMark relation={relation} />
                    {PERSPECTIVE_LABELS[relation]}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.competencyId}>
                <TableCell className="max-sm:px-2">
                  <span className="flex flex-wrap items-center gap-2">
                    {row.name}
                    {row.selfGapLabel && (
                      <Badge variant={row.selfGapLabel === "blindSpot" ? "warning" : "info"}>
                        {SELF_GAP_LABELS[row.selfGapLabel]}
                      </Badge>
                    )}
                  </span>
                </TableCell>
                {shown.map((relation) => (
                  <TableCell key={relation} numeric className="font-semibold max-sm:px-2">
                    <PerspectiveScore row={row} relation={relation} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/** Grafikteki çizginin aynısı: kendi puanı kesikli, seçilen ilişki düz. */
function LegendMark({ relation }: { relation: Relation }) {
  return (
    <svg viewBox="0 0 20 8" aria-hidden="true" className="h-2 w-5 shrink-0">
      <line
        x1="0"
        y1="4"
        x2="20"
        y2="4"
        stroke={RELATION_COLOR[relation]}
        strokeWidth="3"
        strokeDasharray={relation === "self" ? "5 2.5" : undefined}
      />
    </svg>
  );
}

function CompetencyMapChart({ rows, shown }: { rows: readonly PerspectiveRow[]; shown: readonly Relation[] }) {
  const count = rows.length;
  const ring = (score: number) =>
    rows
      .map((_, index) => {
        const { x, y } = mapPoint(index, count, score, RADIUS);
        return `${x},${y}`;
      })
      .join(" ");

  return (
    <div
      role="img"
      aria-label="Yetkinlik haritası; puanlar yandaki tabloda"
      // Alan karedir ki ağ bozulmasın. Negatif kenar: üstte ve altta boşluğu alır, mobilde yanlardaki adlara yer açar.
      className="relative -mx-5 -my-8 aspect-square sm:mx-auto sm:w-full sm:max-w-[560px]"
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
        {RING_SCORES.map((score) => (
          <polygon
            key={score}
            points={ring(score)}
            fill="none"
            stroke="var(--border-card)"
            strokeWidth={score === 5 ? 0.4 : 0.2}
          />
        ))}
        {rows.map((row, index) => {
          const end = mapPoint(index, count, 5, RADIUS);
          return (
            <line key={row.competencyId} x1={50} y1={50} x2={end.x} y2={end.y} stroke="var(--border-card)" strokeWidth={0.2} />
          );
        })}
        {/* Kendi puanı en üstte çizilir. */}
        {shown.toReversed().map((relation) => {
          const shape = mapShape(
            rows.map((row) => row.scores[relation]),
            RADIUS,
          );
          const color = RELATION_COLOR[relation];
          return (
            <g key={relation}>
              {shape.closed && (
                <polygon points={shape.points.map(({ x, y }) => `${x},${y}`).join(" ")} fill={color} fillOpacity={0.14} />
              )}
              {shape.edges.map(({ from, to }) => (
                <line
                  key={`${from.x},${from.y}-${to.x},${to.y}`}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={color}
                  strokeWidth={0.7}
                  strokeLinecap="round"
                  strokeDasharray={relation === "self" ? "1.8 1.4" : undefined}
                />
              ))}
              {shape.points.map(({ x, y }, index) => (
                <circle key={index} cx={x} cy={y} r={1.2} fill={color} />
              ))}
            </g>
          );
        })}
      </svg>
      {rows.map((row, index) => {
        const { x, y } = mapPoint(index, count, LABEL_SCORE, RADIUS);
        const side = Math.abs(x - 50) < 1 ? "center" : x > 50 ? "right" : "left";
        return (
          <span
            key={row.competencyId}
            lang="tr"
            className={`absolute flex text-xs leading-tight font-semibold break-words hyphens-auto sm:text-sm ${
              side === "center"
                ? `w-2/5 -translate-x-1/2 justify-center text-center ${y < 50 ? "-translate-y-full" : ""}`
                : `-translate-y-1/2 ${side === "left" ? "justify-end text-right" : ""}`
            }`}
            style={{
              top: `${y}%`,
              ...(side === "center" && { left: `${x}%` }),
              ...(side === "right" && { left: `${x}%`, right: 0 }),
              ...(side === "left" && { left: 0, right: `${100 - x}%` }),
            }}
          >
            {row.name}
          </span>
        );
      })}
    </div>
  );
}
