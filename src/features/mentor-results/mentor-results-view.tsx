// Mentorun Sonuçlarım ekranı (prototip PAGES.msonuc): anonimlik notu, bütün dönemlerin ortalaması ve
// yolculuğu (Efe, 23 Ara), seçili dönemin yetkinlik çubukları.
// Server Component; dönem seçimi düz GET formundaki çiplerle yapılır (?donem=<id>).
import Link from "next/link";
import { BarChart3, VenetianMask } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatScore } from "@/features/results/calculate-results";
import { compactPeriodLabels, withoutProgramName } from "@/features/results/period-axis-labels";
import { Delta } from "@/components/ui-kit/change-bars";
import { Gauge } from "@/components/ui-kit/gauge";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { ScoreBar } from "@/components/ui-kit/score-bar";

import { MENTOR_RESULTS_PERIOD_PARAM, type MentorResultsData } from "./load-mentor-results";
import { type CompetencyAverage, type MentorJourney, summarizeJourney } from "./mentor-journey";
import { MentorJourneyCard } from "./mentor-journey-card";

export function MentorResultsView({ data }: { data: MentorResultsData }) {
  const selected = data.selectedPeriod;
  const note = (
    <p className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-[color-mix(in_srgb,var(--status-info-fg)_25%,transparent)] bg-[color-mix(in_srgb,var(--status-info-fg)_8%,var(--bg-surface))] p-3.5 text-sm">
      <VenetianMask className="mt-0.5 size-4 shrink-0 text-[var(--status-info-fg)]" aria-hidden="true" />
      <span className="max-w-[65ch]">
        Üye → mentor değerlendirmesi <b>anonimdir</b>. Kimin hangi puanı verdiği gösterilmez; sonuçlar dönem yayımlanınca
        görünür.
      </span>
    </p>
  );

  if (!selected) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Sonuçlarım" />
        {note}
        <EmptyState
          icon={<BarChart3 />}
          role="status"
          title="Sonuçlar henüz yayımlanmadı"
          description="Ekibindeki üyelerin değerlendirmesi, dönem yayımlanınca burada görünür."
          action={
            <Link href="/degerlendirmelerim" className={buttonVariants({ variant: "outline" })}>
              Değerlendirmelerime git
            </Link>
          }
        />
      </div>
    );
  }

  const hasPrevious = data.periods.findIndex((period) => period.id === selected.id) < data.periods.length - 1;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sonuçlarım" />

      {note}

      {/* Efe (23 Ara): the two cards cover every published period; only "Yetkinlik bazında" follows the "Dönem" select. */}
      <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <AverageCard journey={data.journey} />
        <MentorJourneyCard journey={data.journey} />
      </div>

      <Card className="p-[22px]">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div>
            <CardTitle as="h2">Yetkinlik bazında</CardTitle>
            <p className="text-sm text-[var(--text-secondary)] tabular-nums">
              {[
                data.evaluatorCount != null ? `${data.evaluatorCount} üye değerlendirdi` : null,
                hasPrevious ? "Önceki dönemle karşılaştırma" : "Puanlar 1–5 ölçeğinde",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {data.periods.length > 1 ? (
            <PeriodSelect
              label="Dönem"
              selectedId={selected.id}
              options={data.periods.map((period) => ({
                id: period.id,
                label: withoutProgramName(period.label),
                href: `?${new URLSearchParams({ [MENTOR_RESULTS_PERIOD_PARAM]: period.id })}`,
              }))}
            />
          ) : null}
        </div>
        {data.competencies.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Bu dönem için puanlı yetkinlik sonucu yok.</p>
        ) : (
          <div className="flex flex-col gap-3.5">
            {data.competencies.map((competency) => (
              <ScoreBar
                key={competency.competencyId}
                label={competency.name}
                score={competency.score}
                trailing={
                  <span className="w-16 shrink-0 text-center">
                    {competency.delta !== null ? <Delta value={competency.delta} /> : null}
                  </span>
                }
              />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function AverageCard({ journey }: { journey: MentorJourney }) {
  const { average, highest, lowest, scoredCount, evaluationCount } = summarizeJourney(journey);
  const labels = compactPeriodLabels(journey.points.map((point) => point.label));
  const scored = labels.filter((_, index) => journey.points[index]!.overall !== null);
  return (
    <Card className="flex h-full flex-col gap-4 p-[22px]">
      <div>
        <CardTitle as="h2">Genel ortalama</CardTitle>
        <p className="text-sm text-[var(--text-secondary)]">Bütün sprintlerin ortalaması</p>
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
