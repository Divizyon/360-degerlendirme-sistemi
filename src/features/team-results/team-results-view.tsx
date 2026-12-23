// Ekip sonuçları ekranı (US 6.3.1; görünüm CU-z8r3fedk9n: prototip `PAGES.ekip` program ekibi için,
// `PAGES.dir` direktör için). Server Component: sprint ve ekip düz GET bağlantılarıyla seçilir
// (?sprint=<id>&ekip=<teamId>); JavaScript gerekmez. Puan kuralı yok; veriler load-team-results.ts'den.
import { Info, ShieldCheck, Sprout, Star, Users } from "lucide-react";
import type * as React from "react";

import { PrintButton } from "@/components/print-button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatScore } from "@/features/results/calculate-results";
import { rankStrengths } from "@/features/results/result-visuals-math";
import { heatStyle } from "@/components/ui-kit/heat-cell";
import { PageHeader } from "@/components/ui-kit/page-header";
import { ScoreBar, ScoreBarScale } from "@/components/ui-kit/score-bar";
import { SectionCard } from "@/components/ui-kit/section-card";
import { SegmentTabs } from "@/features/sprint-people/segment-tabs";

import { TEAM_RESULTS_MESSAGES, type TeamResultsPageData } from "./load-team-results";
import { ProgramCard, SprintComparison } from "./program-cards";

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


export type TeamResultsAudience = "program" | "director";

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

/**
 * Efe (23 Ara): her yetkinlik bir çubuk. Çubuktaki dikey işaret kapsamın (program ya da seçili ekip) puanlı
 * yetkinliklerinin düz ortalaması, yanındaki sayı bu ortalamayla fark. Genel puan kullanılmaz: o tür ağırlıklarıyla
 * hesaplanır, yetkinlik puanlarıyla aynı ölçü değildir.
 */
function StrengthCards({ data }: { data: TeamResultsPageData }) {
  const items = (data.programOverview?.competencies ?? []).map((c) => ({ id: c.competencyId, name: c.name, score: c.average }));
  const { strengths, growth } = rankStrengths(items);
  const scores = items.flatMap((item) => (item.score === null ? [] : [item.score]));
  // Tek puanlı yetkinlikte ortalama kendisidir; işaret ve fark bilgi vermez.
  const reference =
    scores.length < 2
      ? undefined
      : { value: scores.reduce((sum, score) => sum + score, 0) / scores.length, label: "Yetkinlik ortalaması" };
  const description = reference && `Dikey çizgi: yetkinlik ortalaması (${formatScore(reference.value)})`;
  const list = (ranked: typeof strengths, color: string) =>
    ranked.length === 0 ? (
      <p className="text-sm text-[var(--text-secondary)]">Henüz veri yok</p>
    ) : (
      <ul className="flex flex-col gap-4">
        {ranked.map((item) => (
          <li key={item.id}>
            <ScoreBar layout="stacked" rise label={item.name} score={item.score} color={color} reference={reference} />
          </li>
        ))}
      </ul>
    );
  return (
    <>
      <SectionCard
        title={<span className="inline-flex items-center gap-2"><Star aria-hidden="true" className="size-4" />Güçlü yönler</span>}
        description={strengths.length > 0 ? description : undefined}
        tone="accent"
      >
        {list(strengths, "var(--status-success-fg)")}
      </SectionCard>
      <SectionCard
        title={<span className="inline-flex items-center gap-2"><Sprout aria-hidden="true" className="size-4" />Gelişim alanları</span>}
        description={growth.length > 0 ? description : undefined}
        tone="success"
      >
        {list(growth, "var(--accent-default)")}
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
        <div className="flex flex-col gap-2">
          <ul className="flex flex-col gap-4">
            {competencies.map((competency) => (
              <li key={competency.competencyId}>
                <ScoreBar rise label={competency.name} score={competency.average} />
              </li>
            ))}
          </ul>
          <ScoreBarScale />
        </div>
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
  people,
  tab = "overview",
  subtitle,
  periodSelect,
  actions,
  overview,
  sampleData = false,
  latestSprintName,
  levelDistribution,
}: {
  data: TeamResultsPageData;
  audience?: TeamResultsAudience;
  /** Seçili dönem için yeniden kullanılabilir ProgramLevelCard (izin kontrolü sayfada). */
  programLevel?: React.ReactNode;
  /** "Sprintin kişileri" kartı; yalnız program ekibi rolüne sayfada üretilir (gizlilik: sprint-people/data.ts). */
  people?: React.ReactNode;
  /** Seçili sekme; Kişiler yalnız program ekibinde (direktörde sekme çubuğu yok). */
  tab?: TeamResultsTab;
  /** 086: başlığın altındaki gri satır ("360° Değerlendirme · 4 sprint, 23 kişi"). */
  subtitle?: React.ReactNode;
  /**
   * 086: başlık satırının sağındaki "Dönem" seçici (adres ?sprint= taşıyorsa Sprint ve Ekip seçicileri de). Verilince
   * PDF butonu turuncu "PDF olarak indir" olur ve başlık satırı boş durumda da seçiciyi gösterir.
   */
  periodSelect?: React.ReactNode;
  /**
   * #236: sayfanın işlemleri ("İşlemler" menüsü: program seviyesi, aktarım); rol kontrolü sayfada. Efe (23 Ara):
   * "Sonuç türü" sekmeleri kalktığı için seçicilerle birlikte başlık satırında, PDF butonunun solunda durur.
   */
  actions?: React.ReactNode;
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
  /** "Program geneli" kartındaki kişi dağılımı; yalnız program ekibi rolüne sayfada üretilir. */
  levelDistribution?: React.ReactNode;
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
        periodSelect || actions || data.selectedSprint ? (
          <>
            {periodSelect}
            {actions}
            {data.selectedSprint &&
              (periodSelect ? <PrintButton label="PDF olarak indir" variant="default" /> : <PrintButton />)}
          </>
        ) : undefined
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
      <ProgramCard data={data} levelDistribution={audience === "program" ? levelDistribution : undefined} />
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

/** İkinci seviye seçim: ortak segment seçicinin küçük boyu (sprint-people/segment-tabs.tsx); `?sekme=` bağlantıları. */
function TeamResultsTabs({ link, current }: { link: TeamResultsLink; current: TeamResultsTab }) {
  return (
    <SegmentTabs
      size="sm"
      ariaLabel="Sonuçlar bölümleri"
      current={current}
      items={TABS.map((item) => ({ ...item, href: teamResultsHref(link, item.id) }))}
    />
  );
}
