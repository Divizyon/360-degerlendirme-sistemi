// Ekip sonuçları ekranı (US 6.3.1; görünüm CU-z8r3fedk9n: prototip `PAGES.ekip` program ekibi için,
// `PAGES.dir` direktör için). Server Component: sprint ve ekip düz GET bağlantılarıyla seçilir
// (?sprint=<id>&ekip=<teamId>); JavaScript gerekmez. Puan kuralı yok; veriler load-team-results.ts'den.
import { Info, ShieldCheck, Sprout, Star, Users } from "lucide-react";
import type * as React from "react";

import { PrintButton } from "@/components/print-button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatScore } from "@/features/results/calculate-results";
import { rankStrengths, scorePercent } from "@/features/results/result-visuals-math";
import { Gauge } from "@/components/ui-kit/gauge";
import { heatStyle } from "@/components/ui-kit/heat-cell";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { SectionCard } from "@/components/ui-kit/section-card";
import { SegmentTabs } from "@/features/sprint-people/segment-tabs";
import { cn } from "@/lib/utils";

import { TEAM_RESULTS_MESSAGES, type TeamResultsPageData } from "./load-team-results";

export const SPRINT_PARAM = "sprint";
/** Efe (22 Ara): sayfa sekmelere bölündü; varsayılan Genel bakış, ?sekme=kisiler Kişiler (yalnız program ekibi). */
export const TAB_PARAM = "sekme";
export const PEOPLE_TAB = "kisiler";
export type TeamResultsTab = "overview" | "people";

export function parseTeamResultsTab(value: string | string[] | undefined): TeamResultsTab {
  return (Array.isArray(value) ? value[0] : value) === PEOPLE_TAB ? "people" : "overview";
}

/** Efe (22 Ara): ?ekip= sprintin içinde ekip seçimidir (squad id); yoksa "Tüm ekipler". */
export const TEAM_PARAM = "ekip";
export const ITERATION_PARAM = "iterasyon";

/** Sonuçlar bağlantısının kapsamı: dönem (iterasyon) → sprint → ekip. */
export type TeamResultsLink = { sprintId: number; iterationId?: number | null; teamId?: number | null };

/**
 * Kapsam ve sekme birlikte; sprint ya da sekme değişince diğerleri korunur. Sayı verilirse yalnız sprint
 * (eski çağrılar); nesne verilirse ?iterasyon=&sprint=&ekip=&sekme= (boşlar yazılmaz).
 */
export function teamResultsHref(target: number | TeamResultsLink, tab: TeamResultsTab = "overview"): string {
  const link: TeamResultsLink = typeof target === "number" ? { sprintId: target } : target;
  const params = new URLSearchParams();
  if (link.iterationId != null) params.set(ITERATION_PARAM, String(link.iterationId));
  params.set(SPRINT_PARAM, String(link.sprintId));
  if (link.teamId != null) params.set(TEAM_PARAM, String(link.teamId));
  if (tab === "people") params.set(TAB_PARAM, PEOPLE_TAB);
  return `?${params.toString()}`;
}

/** Görünümün şu anki kapsamıyla bağlantı (sprint değişebilir; dönem ve ekip korunur). */
function scopedLink(data: TeamResultsPageData, sprintId: number): TeamResultsLink {
  return { sprintId, iterationId: data.iterationId ?? null, teamId: data.selectedTeamId ?? null };
}
/** Aynı sprintte birden çok değerlendirmesi olan ekipte hangi değerlendirme: ?sira=2. */
export const ROUND_PARAM = "sira";

const SCALE = "(1–5)";
const BAR_COLORS = ["var(--accent-default)", "var(--chart-mentor)", "var(--status-success-fg)"] as const;

export type TeamResultsAudience = "program" | "director";

function signed(value: number): string {
  return `${value >= 0 ? "+" : "−"}${formatScore(Math.abs(value))}`;
}

function SprintSwitch({ data, tab }: { data: TeamResultsPageData; tab: TeamResultsTab }) {
  return (
    <PeriodSelect
      label="Değerlendirme dönemi"
      hideLabel
      selectedId={data.selectedSprint ? String(data.selectedSprint.id) : null}
      options={data.sprints.map((sprint) => ({
        id: String(sprint.id),
        label: sprint.name,
        description: sprint.dateLabel ?? null,
        href: teamResultsHref(scopedLink(data, sprint.id), tab),
      }))}
    />
  );
}

/** Örnek veri modunda başlığın altındaki görünür açıklama (role="status"); rozetin title'ı da aynı metin. */
export const SAMPLE_DATA_NOTE = "Henüz yayımlanmış sonuç yok; ekran örnek veriyle gösteriliyor.";

/** "Örnek veri" rozeti: başlığın yanında, yalnız özet örnek veriyle gösterilirken (sample-overview.ts). */
function SampleDataBadge() {
  return (
    <span
      data-slot="sample-data-badge"
      title={SAMPLE_DATA_NOTE}
      className="ml-3 inline-flex items-center rounded-full bg-[var(--accent-subtle)] px-2.5 py-0.5 align-middle font-sans text-xs font-semibold tracking-normal text-[var(--status-warning-fg)]"
    >
      Örnek veri
    </span>
  );
}

function InfoTip({ text }: { text: string }) {
  return (
    <span title={text} aria-label={text} className="ml-2 inline-flex align-middle text-[var(--text-secondary)]">
      <Info aria-hidden="true" className="size-4" />
    </span>
  );
}

function ProgramCard({ data }: { data: TeamResultsPageData }) {
  const overview = data.programOverview;
  const average = overview?.overall.average ?? null;
  const delta = data.previousSprintDelta ?? null;
  return (
    <SectionCard
      title="Program geneli"
      description={
        overview ? (
          <>
            {overview.publishedTeamCount} / {overview.teamCount} ekip yayımlandı
          </>
        ) : undefined
      }
      className="text-center"
    >
      {average === null ? (
        <p className="font-heading text-[2.4em] font-semibold text-[var(--text-secondary)]">—</p>
      ) : (
        <>
          <Gauge value={average} label={`Program genel puanı ${SCALE}`} valueText={formatScore(average)} />
          <p className="-mt-3 font-heading text-[2.4em] leading-none font-semibold tabular-nums">
            {formatScore(average)}
            <span className="text-base font-semibold text-[var(--text-secondary)]"> / 5</span>
          </p>
        </>
      )}
      {delta === null ? (
        <p className="text-sm text-[var(--text-secondary)]">Önceki sprintle karşılaştırma yok</p>
      ) : (
        <p className="flex justify-center">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-[var(--radius-button)] px-2.5 py-0.5 text-xs font-semibold tabular-nums",
              delta >= 0
                ? "bg-[color-mix(in_srgb,var(--status-success-fg)_12%,var(--bg-surface))] text-[var(--status-success-fg)]"
                : "bg-[color-mix(in_srgb,var(--status-error-fg)_12%,var(--bg-surface))] text-[var(--status-error-fg)]",
            )}
          >
            {delta >= 0 ? "▲" : "▼"} {signed(delta)} önceki sprinte göre
          </span>
        </p>
      )}
    </SectionCard>
  );
}

/**
 * "Sprint karşılaştırması" (Efe, 21 Ara; eski "Ekip karşılaştırması"nın yerinde, aynı kalıp): iterasyonun her
 * sprinti bir satır, "%katılım · puan" ve çubuk; kesikli çizgi bu sprintlerin ortalaması. Puan sprintin bütün
 * değerlendirmelerinin (turlar dahil) dönem ağırlıklarıyla hesaplanmış genel puan ortalaması (sprintScore).
 */
function SprintComparison({ data }: { data: TeamResultsPageData }) {
  const rows = data.sprintComparison?.rows ?? [];
  const average = data.sprintComparison?.programAverage ?? null;
  if (rows.length === 0) return null;
  return (
    <SectionCard title="Sprint karşılaştırması" description="Sprint genel puanı · kesikli çizgi program ortalaması">
      <div className="relative flex flex-col gap-3.5">
        {rows.map((row, index) => (
          <div key={row.sprintId} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold">{row.name}</span>
              <span className="tabular-nums">
                {row.percent !== null && <span className="text-[var(--text-secondary)]">%{row.percent} katılım · </span>}
                {row.average === null ? (
                  <span className="text-[var(--text-secondary)]">—</span>
                ) : (
                  <b>{formatScore(row.average)}</b>
                )}
              </span>
            </div>
            {row.average === null ? (
              <div
                aria-hidden="true"
                className="h-3 rounded-[var(--radius-button)] bg-[repeating-linear-gradient(135deg,var(--bg-muted)_0_5px,var(--bg-card)_5px_10px)]"
              />
            ) : (
              <MeterBar percent={scorePercent(row.average)} size="lg" color={BAR_COLORS[index % BAR_COLORS.length]} />
            )}
          </div>
        ))}
        {average !== null && (
          <div
            aria-hidden="true"
            title={`Program ortalaması: ${formatScore(average)}`}
            className="pointer-events-none absolute inset-y-0 border-l-2 border-dashed border-[var(--border-strong)]"
            style={{ left: `${scorePercent(average)}%` }}
          />
        )}
      </div>
    </SectionCard>
  );
}

function StrengthCards({ data }: { data: TeamResultsPageData }) {
  const { strengths, growth } = rankStrengths(
    (data.programOverview?.competencies ?? []).map((c) => ({ id: c.competencyId, name: c.name, score: c.average })),
  );
  const list = (items: typeof strengths) =>
    items.length === 0 ? (
      <p className="text-sm text-[var(--text-secondary)]">Henüz veri yok</p>
    ) : (
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3">
            <span>{item.name}</span>
            <b className="tabular-nums">{item.score === null ? "—" : formatScore(item.score)}</b>
          </li>
        ))}
      </ul>
    );
  return (
    <>
      <SectionCard title={<span className="inline-flex items-center gap-2"><Star aria-hidden="true" className="size-4" />Güçlü yönler</span>} tone="accent">
        {list(strengths)}
      </SectionCard>
      <SectionCard title={<span className="inline-flex items-center gap-2"><Sprout aria-hidden="true" className="size-4" />Gelişim alanları</span>} tone="success">
        {list(growth)}
      </SectionCard>
    </>
  );
}

function ProgramCompetencyBars({ data }: { data: TeamResultsPageData }) {
  const competencies = data.programOverview?.competencies ?? [];
  return (
    <SectionCard title="Yetkinlik bazında program ortalaması" description="1–5 ölçeği">
      {competencies.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">Bu dönem için program geneli yetkinlik sonucu yok.</p>
      ) : (
        <ul className="flex flex-col gap-3.5">
          {competencies.map((competency) => (
            <li key={competency.competencyId} className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3">
              <span className="truncate text-sm font-semibold">{competency.name}</span>
              <MeterBar
                percent={scorePercent(competency.average)}
                size="lg"
                color={competency.average === null ? undefined : heatStyle(competency.average).background}
              />
              <b className="text-right tabular-nums">{competency.average === null ? "—" : formatScore(competency.average)}</b>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function CompetencyTeamHeatmap({ data }: { data: TeamResultsPageData }) {
  const competencies = data.programOverview?.competencies ?? [];
  const averages = data.teamCompetencyAverages ?? [];
  const cell = (periodId: string, competencyId: string) =>
    averages.find((row) => row.periodId === periodId && row.competencyId === competencyId)?.average ?? null;
  return (
    <SectionCard
      title="Yetkinlik × ekip"
      description="Her hücre o ekibin yetkinlik ortalaması (1–5). Son satır program ortalaması."
    >
      {competencies.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">Henüz veri yok</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-1 text-sm">
            <thead>
              <tr>
                <th scope="col" className="w-36" />
                {competencies.map((c) => (
                  <th key={c.competencyId} scope="col" className="px-1 pb-1 text-xs font-semibold text-[var(--text-secondary)]">
                    {c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.teams.map((team) => (
                <tr key={team.periodId}>
                  <th scope="row" className="pr-2 text-left font-semibold">
                    {team.teamName}
                  </th>
                  {competencies.map((c) => {
                    const value = cell(team.periodId, c.competencyId);
                    return (
                      <td key={c.competencyId} className="rounded-[var(--radius-button)] py-2.5 text-center font-semibold tabular-nums" style={value === null ? undefined : heatStyle(value)}>
                        {value === null ? <span className="text-[var(--text-secondary)]">—</span> : formatScore(value)}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <th scope="row" className="pr-2 text-left font-bold">
                  Program
                </th>
                {competencies.map((c) => (
                  <td
                    key={c.competencyId}
                    className="rounded-[var(--radius-button)] py-2.5 text-center font-semibold tabular-nums outline-2 -outline-offset-2 outline-[var(--accent-default)]"
                    style={c.average === null ? undefined : heatStyle(c.average)}
                  >
                    {c.average === null ? "—" : formatScore(c.average)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        <Info aria-hidden="true" className="size-4" />
        Yayımlanmamış ekipler tabloda yer almaz. Eksik puanlar sıfır sayılmaz.
      </p>
    </SectionCard>
  );
}

export function TeamResultsView({
  data,
  audience = "program",
  programLevel,
  programLevelLink,
  importsLink,
  people,
  tab = "overview",
  hideSprintSwitch = false,
  subtitle,
  periodSelect,
  overview,
  sampleData = false,
  latestSprintName,
}: {
  data: TeamResultsPageData;
  audience?: TeamResultsAudience;
  /** Seçili dönem için yeniden kullanılabilir ProgramLevelCard (izin kontrolü sayfada). */
  programLevel?: React.ReactNode;
  /** Program ekibi üst çubuğunda /program-seviyesi bağlantısı. */
  programLevelLink?: React.ReactNode;
  /** Efe (22 Ara): program ekibi üst çubuğunda "Aktarım" butonu (menüden kalktı); rol kontrolü sayfada. */
  importsLink?: React.ReactNode;
  /** "Sprintin kişileri" kartı; yalnız program ekibi rolüne sayfada üretilir (gizlilik: sprint-people/data.ts). */
  people?: React.ReactNode;
  /** Seçili sekme; Kişiler yalnız program ekibinde (direktörde sekme çubuğu yok). */
  tab?: TeamResultsTab;
  /** Efe (22 Ara): sprint seçici sayfada ayrıca çizildiğinde (ResultsScopeSelectors) başlıktaki SprintSwitch çizilmez. */
  hideSprintSwitch?: boolean;
  /** 086: başlığın altındaki gri satır ("360° Değerlendirme · 4 sprint, 23 kişi"). */
  subtitle?: React.ReactNode;
  /**
   * 086: başlık satırının sağındaki "Dönem" seçici (adres ?sprint= taşıyorsa Sprint ve Ekip seçicileri de). Verilince
   * PDF butonu turuncu "PDF olarak indir" olur ve başlık satırı boş durumda da seçiciyi gösterir.
   */
  periodSelect?: React.ReactNode;
  /** 086: özet satırı ve sprint sütunlu büyük kart; başlığın altında, sekmelerin üstünde. */
  overview?: React.ReactNode;
  /**
   * Yayımlanmış sonuç yokken `overview` örnek veriyle (sample-overview.ts) verilir: başlıkta "Örnek veri" rozeti
   * çizilir ve boş durum mesajının yerine özet gösterilir. Gerçek veride false kalır.
   */
  sampleData?: boolean;
  /**
   * Adreste ?sprint= yokken alt bölümler dönemin en son sprintini gösterir; verilirse alt bloğun başına
   * "Son sprint: <ad>" yazılır. Sprint açıkça seçildiyse verilmez (bar o sprinti gösterir).
   */
  latestSprintName?: string;
}) {
  const activeTab: TeamResultsTab = audience === "program" ? tab : "overview";
  // Efe (22 Ara): başlığın altındaki açıklama satırı kalktı; bilgi (i) ikonu başlıkta kalır.
  // Efe (23 Ara): başlık "Sprint sonuçları" (yan menüdeki öğenin adı da bu).
  const header = (
    <PageHeader
      description={subtitle}
      title={
        <>
          Sprint sonuçları
          {sampleData && <SampleDataBadge />}
          <InfoTip
            text={
              audience === "director"
                ? "Direktörlük yalnızca toplu sonucu görür: program ve ekip ortalamaları. Kişi ve değerlendirici bazında puan gösterilmez."
                : "Sonucu yayımlanmış ekipler gösterilir. Puanlar yalnızca geçerli puanı olan katılımcılardan hesaplanır; eksik puanlar sıfır sayılmaz."
            }
          />
        </>
      }
      actions={
        <>
          {audience === "program" && programLevelLink}
          {audience === "program" && importsLink}
          {data.selectedSprint && !hideSprintSwitch && <SprintSwitch data={data} tab={activeTab} />}
          {periodSelect}
          {data.selectedSprint &&
            (periodSelect ? <PrintButton label="PDF olarak indir" variant="default" /> : <PrintButton />)}
        </>
      }
    />
  );

  if (data.selectedSprint === null) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        {sampleData && overview ? (
          <>
            <p role="status" data-slot="sample-data-note" className="-mt-2 text-sm text-[var(--text-secondary)]">
              {SAMPLE_DATA_NOTE}
            </p>
            {overview}
          </>
        ) : (
          <EmptyState icon={<Users />} role="status" title="Gösterilecek ekip sonucu yok" description={TEAM_RESULTS_MESSAGES.noPublished} />
        )}
      </div>
    );
  }

  // Efe (21 Ara): one grid for both audiences, no empty column. Sprint trendi card removed.
  const topRow = (
    <div className="grid gap-4 lg:grid-cols-3">
      <ProgramCard data={data} />
      {programLevel ?? (
        <SectionCard title="Program seviyesi" description={data.selectedSprint.name} tone="accent">
          <p className="text-sm text-[var(--text-secondary)]">Henüz veri yok</p>
        </SectionCard>
      )}
      <SprintComparison data={data} />
    </div>
  );

  const secondRow = (
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <ProgramCompetencyBars data={data} />
      <div className="flex flex-col gap-4">
        <StrengthCards data={data} />
      </div>
    </div>
  );

  const latestSprintLabel = latestSprintName ? (
    <p data-slot="latest-sprint-label" className="mt-2 text-sm text-[var(--text-secondary)]">
      Son sprint: <b className="font-semibold text-[var(--text-primary)]">{latestSprintName}</b>
    </p>
  ) : null;

  if (audience === "director") {
    return (
      <div className="flex flex-col gap-4">
        {header}
        {overview}
        {latestSprintLabel}
        <p className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-[color-mix(in_srgb,var(--status-info-fg)_25%,transparent)] bg-[color-mix(in_srgb,var(--status-info-fg)_8%,var(--bg-surface))] p-3.5 text-sm">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--status-info-fg)]" />
          <span>
            Bu ekranda yalnızca <b>ortalamalar</b> var. Kişi sonuçları, yorumlar ve kimin kimi değerlendirdiği direktörlüğe
            gösterilmez.
          </span>
        </p>
        {topRow}
        {secondRow}
        <CompetencyTeamHeatmap data={data} />
      </div>
    );
  }

  const sprintId = data.selectedSprint.id;
  return (
    <div className="flex flex-col gap-4">
      {header}
      {overview}
      {latestSprintLabel}
      <TeamResultsTabs link={scopedLink(data, sprintId)} current={activeTab} />
      {activeTab === "people" ? (
        (people ?? <p className="text-sm text-[var(--text-secondary)]">Henüz veri yok</p>)
      ) : (
        <>
          {topRow}
          {secondRow}
        </>
      )}
    </div>
  );
}

const TABS: { id: TeamResultsTab; label: string }[] = [
  { id: "overview", label: "Genel bakış" },
  { id: "people", label: "Kişiler" },
];

/** Ortak segment seçici (sprint-people/segment-tabs.tsx, 3b3b218 kalıbı); `?sekme=` bağlantıları. */
function TeamResultsTabs({ link, current }: { link: TeamResultsLink; current: TeamResultsTab }) {
  return (
    <SegmentTabs
      ariaLabel="Sonuçlar bölümleri"
      current={current}
      items={TABS.map((item) => ({ ...item, href: teamResultsHref(link, item.id) }))}
    />
  );
}
