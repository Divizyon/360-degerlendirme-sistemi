// Mentorun Sonuçlarım ekranı (prototip PAGES.msonuc): anonimlik notu, bütün dönemlerin ortalaması ve
// yolculuğu (Efe, 23 Ara), seçili dönemin yetkinlik çubukları.
// Server Component; dönem seçimi düz GET formundaki çiplerle yapılır (?donem=<id>).
import Link from "next/link";
import { BarChart3, VenetianMask } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { withoutProgramName } from "@/features/results/period-axis-labels";
import { Delta } from "@/components/ui-kit/change-bars";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { ScoreBar } from "@/components/ui-kit/score-bar";

import { MENTOR_RESULTS_PERIOD_PARAM, type MentorResultsData } from "./load-mentor-results";
import { journeyIterations } from "./mentor-journey";
import { MentorJourneySection } from "./mentor-journey-section";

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

      {/* Efe (23 Ara): these two cards cover a whole iteration; only "Yetkinlik bazında" follows the "Dönem" select. */}
      <MentorJourneySection journey={data.journey} iterations={journeyIterations(data.journey.points)} />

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
