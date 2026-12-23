// Mentorun Sonuçlarım ekranı (prototip PAGES.msonuc): anonimlik notu, bütün dönemlerin ortalaması ve
// yolculuğu (Efe, 23 Ara), seçili dönemin yetkinlik çubukları.
// Efe (23 Ara): Özet, Gelişimim ve Yorumlar katılımcının sayfasındaki gibi tarayıcı sekmesidir; seçiciler panelin üstündedir.
// Server Component; dönem (?donem=) ve sekme (?gorunum=) adrestedir.
import Link from "next/link";
import type * as React from "react";
import { BarChart3, VenetianMask } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Delta } from "@/components/ui-kit/change-bars";
import { BrowserTabs } from "@/components/ui-kit/browser-tabs";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { ScoreBar } from "@/components/ui-kit/score-bar";
import { MY_RESULTS_TABS, myResultsHref, type MyResultsView } from "@/features/results/my-results-nav";

import { CompetencyTimeline } from "./competency-timeline";
import type { MentorResultsData } from "./load-mentor-results";
import { MentorAverageCard } from "./mentor-average-card";
import { MentorJourneyCard } from "./mentor-journey-card";
import { type ScopeOption, splitTeam } from "./period-scope";

/** The participant's tabs and addresses (?gorunum=) without the printed report card. */
export type MentorResultsTab = Exclude<MyResultsView, "karne">;

export function MentorResultsView({
  data,
  view = "ozet",
  commentCount = null,
  comments = null,
}: {
  data: MentorResultsData;
  view?: MentorResultsTab;
  /** Comments of the chosen period; null when they could not be read. */
  commentCount?: number | null;
  /** Content of the Yorumlar tab (the page reads it with the Geri bildirimler reader). */
  comments?: React.ReactNode;
}) {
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

  const hasPrevious = data.competencies.some((competency) => competency.delta !== null);
  const periodHref = (periodId: string) => myResultsHref({ view, periodId });
  // A choice with one option is not shown.
  const choice = (label: string, options: readonly ScopeOption[], selectedKey: string) =>
    options.length > 1 ? (
      <PeriodSelect
        label={label}
        selectedId={selectedKey}
        options={options.map((option) => ({ id: option.key, label: option.label, href: periodHref(option.periodId) }))}
      />
    ) : null;
  const { iterations, iterationKey, teams, teamKey } = data.scope ?? { iterations: [], iterationKey: "", teams: [], teamKey: "" };
  const toolbar = (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 empty:hidden">
      {choice("İterasyon", iterations, iterationKey)}
      {choice("Ekip", teams, teamKey)}
      {/* Gelişimim shows every sprint, so it has no period choice. */}
      {view === "gelisim"
        ? null
        : choice("Dönem", data.periods.map((period) => ({ key: period.id, label: splitTeam(period.label).rest, periodId: period.id })), selected.id)}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sonuçlarım" />

      {note}

      <BrowserTabs
        label="Sonuç görünümü"
        current={view}
        tabs={MY_RESULTS_TABS.map((tab) => ({
          key: tab.view,
          label: tab.view === "yorumlar" && commentCount !== null ? `${tab.label} (${commentCount})` : tab.label,
          href: myResultsHref({ view: tab.view, periodId: selected.id }),
        }))}
      >
        <div className="flex min-w-0 flex-col gap-6">
          {toolbar}
          {view === "yorumlar" ? (
            comments
          ) : view === "gelisim" ? (
            <>
              <MentorJourneyCard journey={data.journey} />
              <CompetencyTimeline journey={data.journey} />
            </>
          ) : (
            <>
              {/* Efe (23 Ara): the two cards cover every sprint of the iteration and team; "Yetkinlik bazında" is one period. */}
              <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <MentorAverageCard journey={data.journey} />
                <MentorJourneyCard journey={data.journey} />
              </div>
              <CompetencyScores data={data} periodName={splitTeam(selected.label).rest} hasPrevious={hasPrevious} />
            </>
          )}
        </div>
      </BrowserTabs>
    </div>
  );
}

function CompetencyScores({ data, periodName, hasPrevious }: { data: MentorResultsData; periodName: string; hasPrevious: boolean }) {
  return (
    <Card className="p-[22px]">
      <div>
        <CardTitle as="h2">Yetkinlik bazında</CardTitle>
        <p className="text-sm text-[var(--text-secondary)] tabular-nums">
          {[
            periodName,
            data.evaluatorCount != null ? `${data.evaluatorCount} üye değerlendirdi` : null,
            hasPrevious ? "Önceki dönemle karşılaştırma" : "Puanlar 1–5 ölçeğinde",
          ]
            .filter(Boolean)
            .join(" · ")}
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
  );
}
