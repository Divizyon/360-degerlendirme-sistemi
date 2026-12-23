"use client";

// "Genel ortalama" and the journey chart of one iteration (Efe, 23 Ara). The "İterasyon" select next to "Puan"
// drives both; it starts at the newest and is hidden when there is only one.
import { useState } from "react";

import { Card, CardTitle } from "@/components/ui/card";
import { Gauge } from "@/components/ui-kit/gauge";
import { formatScore } from "@/features/results/calculate-results";

import {
  type CompetencyAverage,
  iterationJourney,
  type JourneyIteration,
  type MentorJourney,
  shortSprintLabels,
  summarizeJourney,
} from "./mentor-journey";
import { MentorJourneyCard } from "./mentor-journey-card";

export function MentorJourneySection({ journey, iterations }: { journey: MentorJourney; iterations: readonly JourneyIteration[] }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const selected = iterations.find(({ key }) => key === chosen) ?? iterations[0];
  const several = iterations.length > 1;
  const shown = selected ? iterationJourney(journey, selected.key) : journey;
  return (
    <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <AverageCard journey={shown} iteration={several && selected ? selected.label : null} />
      <MentorJourneyCard
        journey={shown}
        iterations={several ? iterations : []}
        selectedIteration={selected?.key ?? ""}
        onIteration={setChosen}
      />
    </div>
  );
}

function AverageCard({ journey, iteration }: { journey: MentorJourney; iteration: string | null }) {
  const { average, highest, lowest, scoredCount, evaluationCount } = summarizeJourney(journey);
  const labels = shortSprintLabels(journey.points.map((point) => point.label));
  const scored = labels.filter((_, index) => journey.points[index]!.overall !== null);
  return (
    <Card className="flex h-full flex-col gap-4 p-[22px]">
      <div>
        <CardTitle as="h2">Genel ortalama</CardTitle>
        <p className="text-sm text-[var(--text-secondary)]">{iteration ? `${iteration} sprintlerinin ortalaması` : "Bütün sprintlerin ortalaması"}</p>
      </div>
      {average === null ? (
        <p className="py-6 text-sm text-[var(--text-secondary)]">Henüz puanlı değerlendirme yok.</p>
      ) : (
        <>
          <div className="text-center">
            <Gauge rise value={average} label="Genel ortalama" valueText={formatScore(average)} />
            <p className="-mt-3 font-heading text-[2.5rem] leading-none font-semibold tabular-nums">{formatScore(average)}</p>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">5 üzerinden</p>
          </div>
          {highest && (
            <dl className="grid grid-cols-2 gap-3">
              <Extreme label="En yüksek" item={highest} color="var(--status-success-fg)" />
              {lowest && <Extreme label="En düşük" item={lowest} color="var(--accent-default)" />}
            </dl>
          )}
          <p className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-[var(--border-default)] pt-3.5 text-sm tabular-nums">
            <b className="font-semibold">
              {evaluationCount === null ? `${scoredCount} dönem` : `${scoredCount} dönemde ${evaluationCount} değerlendirme`}
            </b>
            <span className="text-[var(--text-secondary)]">
              {scored.length > 1 ? `${scored[0]} – ${scored[scored.length - 1]}` : scored[0]}
            </span>
          </p>
        </>
      )}
    </Card>
  );
}

function Extreme({ label, item, color }: { label: string; item: CompetencyAverage; color: string }) {
  return (
    <div className="min-w-0 rounded-[var(--radius-card)] bg-[var(--bg-card)] p-3.5">
      <dt className="flex items-center gap-1.5 text-sm text-[var(--text-secondary)]">
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: color }} />
        {label}
      </dt>
      <dd>
        <span className="block font-heading text-2xl font-semibold tabular-nums">{formatScore(item.score)}</span>
        <span className="block text-sm font-semibold wrap-anywhere">{item.name}</span>
      </dd>
    </div>
  );
}
