"use client";

// "Yetkinlik profilin": two periods on one radar, for the overall score or one relation.
import { useId, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RadarOrBars } from "@/components/ui-kit/radar-or-bars";
import { selectClassName } from "@/features/period/form-styles";

import { formatScore, RELATIONS, type Relation } from "./calculate-results";
import { competencyChanges, type JourneyPeriod } from "./my-journey";
import { profileSentence } from "./my-result-sentences";
import { ChangeChip, Insight, Legend, PERIOD_COLORS, RELATION_SHORT_LABELS } from "./result-pieces";

const text = (score: number | null) => (score === null ? "—" : formatScore(score));

export function CompetencyProfileCard({
  first,
  second,
  forward,
}: {
  first: JourneyPeriod;
  second: JourneyPeriod;
  /** The second period is the newer one. */
  forward: boolean;
}) {
  const id = useId();
  const [relation, setRelation] = useState<Relation | null>(null);
  const changes = competencyChanges(first, second, relation);
  // A missing score would be drawn as 0, so only competencies with both scores are on the chart.
  const drawn = changes.filter((item) => item.first !== null && item.second !== null);
  const series = [
    { name: first.title, color: PERIOD_COLORS.first, values: drawn.map((item) => item.first), dashed: true },
    { name: second.title, color: PERIOD_COLORS.second, values: drawn.map((item) => item.second) },
  ];
  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <CardTitle as="h2">Yetkinlik profilin</CardTitle>
          <Legend items={series.map((item) => ({ label: item.name, color: item.color }))} />
        </div>
        <div className="flex w-full flex-col gap-1 sm:w-56">
          <label htmlFor={id} className="text-sm text-[var(--text-secondary)]">
            Kimin puanı
          </label>
          <select
            id={id}
            value={relation ?? ""}
            onChange={(event) => setRelation(RELATIONS.find((item) => item === event.target.value) ?? null)}
            className={selectClassName}
          >
            <option value="">Genel</option>
            {RELATIONS.map((item) => (
              <option key={item} value={item}>
                {RELATION_SHORT_LABELS[item]}
              </option>
            ))}
          </select>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {drawn.length > 0 ? (
            <RadarOrBars
              axes={drawn.map((item) => item.name)}
              series={series}
              size={420}
              label={`${first.title} ve ${second.title} yetkinlik puanları; değerler yandaki listede`}
            />
          ) : (
            <p className="text-[var(--text-secondary)]">Bu seçimde iki dönemde de puanı olan yetkinlik yok.</p>
          )}
          <ul>
            {changes.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[var(--border-default)] py-3 first:border-t-0"
              >
                <span className="font-semibold">{item.name}</span>
                <span className="flex items-center gap-2 font-semibold tabular-nums">
                  {text(item.first)} → {text(item.second)}
                  <ChangeChip difference={item.difference} />
                </span>
              </li>
            ))}
          </ul>
        </div>
        <Insight>{profileSentence(changes, forward)}</Insight>
      </CardContent>
    </Card>
  );
}
