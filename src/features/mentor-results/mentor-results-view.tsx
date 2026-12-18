// Mentorun Sonuçlarım ekranı (prototip PAGES.msonuc): anonimlik notu, genel puan göstergesi ve yetkinlik çubukları.
// Server Component; dönem seçimi düz GET formundaki çiplerle yapılır (?donem=<id>).
import Link from "next/link";
import { BarChart3, VenetianMask } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { formatScore } from "@/features/results/calculate-results";
import { Delta } from "@/features/ui-kit/change-bars";
import { Gauge } from "@/features/ui-kit/gauge";
import { PageHeader } from "@/features/ui-kit/page-header";
import { ScoreBar } from "@/features/ui-kit/score-bar";

import { MENTOR_RESULTS_PERIOD_PARAM, type MentorResultsData } from "./load-mentor-results";

const DESCRIPTION = "Ekibindeki üyelerin sana yaptığı değerlendirmenin özeti";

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
        <PageHeader title="Sonuçlarım" description={DESCRIPTION} />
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
      <PageHeader
        title="Sonuçlarım"
        description={`${DESCRIPTION} · ${selected.label}`}
        actions={
          data.periods.length > 1 ? (
            <form method="get" className="flex flex-wrap gap-2" aria-label="Değerlendirme dönemi">
              {data.periods.map((period) => (
                <Chip
                  key={period.id}
                  type="submit"
                  name={MENTOR_RESULTS_PERIOD_PARAM}
                  value={period.id}
                  selected={period.id === selected.id}
                >
                  {period.label}
                </Chip>
              ))}
            </form>
          ) : null
        }
      />

      {note}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="items-center p-[22px] text-center">
          <div className="w-full text-left">
            <CardTitle>Genel puan</CardTitle>
            <p className="text-sm text-[var(--text-secondary)]">Üyelerin anonim değerlendirmesi</p>
          </div>
          {data.overallScore === null ? (
            <p className="py-6 text-sm text-[var(--text-secondary)]">Bu dönem puanlı değerlendirme yok.</p>
          ) : (
            <>
              <Gauge value={data.overallScore} label="Genel puan" valueText={formatScore(data.overallScore)} />
              <p className="-mt-3 font-heading text-[2.5rem] leading-none font-semibold tabular-nums">
                {formatScore(data.overallScore)}
                <span className="text-base font-semibold text-[var(--text-secondary)]"> / 5</span>
              </p>
            </>
          )}
          {data.overallDelta !== null ? <Delta value={data.overallDelta} suffix="önceki döneme göre" /> : null}
          <p className="text-sm text-[var(--text-secondary)] tabular-nums">
            {data.evaluatorCount != null ? `${data.evaluatorCount} üye değerlendirdi` : "—"}
          </p>
        </Card>

        <Card className="p-[22px] lg:col-span-2">
          <div>
            <CardTitle>Yetkinlik bazında</CardTitle>
            <p className="text-sm text-[var(--text-secondary)]">
              {hasPrevious ? "Önceki dönemle karşılaştırma" : "Puanlar 1–5 ölçeğinde"}
            </p>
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
    </div>
  );
}
