// Ekip sonuçları ekranı (US 6.3.1; görünüm CU-z8r3fedk9n: prototip `PAGES.ekip` program ekibi için,
// `PAGES.dir` direktör için). Server Component: sprint ve ekip düz GET bağlantılarıyla seçilir
// (?sprint=<id>&ekip=<teamId>); JavaScript gerekmez. Puan kuralı yok; veriler load-team-results.ts'den.
import { Clock, Info, Lock, ShieldCheck, Sprout, Star, Users } from "lucide-react";
import Link from "next/link";
import type * as React from "react";

import { PrintButton } from "@/components/print-button";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatScore, RELATIONS } from "@/features/results/calculate-results";
import { rankStrengths, scorePercent, selfVsOthersGap } from "@/features/results/result-visuals-math";
import { GapBar } from "@/features/ui-kit/gap-bar";
import { Gauge } from "@/features/ui-kit/gauge";
import { HeatCell, heatStyle } from "@/features/ui-kit/heat-cell";
import { KpiCard } from "@/features/ui-kit/kpi-card";
import { LineChart } from "@/features/ui-kit/line-chart";
import { MeterBar } from "@/features/ui-kit/meter-bar";
import { PageHeader } from "@/features/ui-kit/page-header";
import { Radar } from "@/features/ui-kit/radar";
import { SectionCard } from "@/features/ui-kit/section-card";
import { RATER_TYPE_LABELS } from "@/lib/rater-types";
import { cn } from "@/lib/utils";

import { TEAM_RESULTS_MESSAGES, type TeamResultsPageData } from "./load-team-results";
import { participationLabel, type TeamParticipation } from "./team-participation";
import type { TeamScore } from "./team-scores";

export const SPRINT_PARAM = "sprint";
export const TEAM_PARAM = "ekip";

const NOT_CALCULATED = "Hesaplanamadı";
const SCALE = "(1–5)";
const TEAM_BAR_COLORS = ["var(--accent-default)", "var(--chart-mentor)", "var(--status-success-fg)"] as const;
const RELATION_COLORS: Record<(typeof RELATIONS)[number], string> = {
  self: "var(--chart-self)",
  teammate: "var(--chart-peer)",
  mentor: "var(--chart-mentor)",
  program_team: "var(--chart-lead)",
};

export type TeamResultsAudience = "program" | "director";

function signed(value: number): string {
  return `${value >= 0 ? "+" : "−"}${formatScore(Math.abs(value))}`;
}

function hrefFor(sprintId: number, teamId?: number): string {
  const params = new URLSearchParams({ [SPRINT_PARAM]: String(sprintId) });
  if (teamId !== undefined) params.set(TEAM_PARAM, String(teamId));
  return `?${params.toString()}`;
}

function SprintSwitch({ data }: { data: TeamResultsPageData }) {
  return (
    <nav aria-label="Değerlendirme dönemi" className="flex flex-wrap gap-1 rounded-[var(--radius-button)] bg-[var(--bg-muted)] p-1">
      {data.sprints.map((sprint) => {
        const selected = sprint.id === data.selectedSprint?.id;
        return (
          <Link
            key={sprint.id}
            href={hrefFor(sprint.id)}
            aria-current={selected ? "page" : undefined}
            className={cn(
              "inline-flex min-h-9 items-center rounded-[var(--radius-button)] px-3.5 text-sm font-semibold transition-colors",
              selected
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-rest)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
            )}
          >
            <span className="flex flex-col leading-tight">
              {sprint.name}
              {sprint.dateLabel && <small className="text-xs font-normal text-[var(--text-secondary)]">{sprint.dateLabel}</small>}
            </span>
          </Link>
        );
      })}
    </nav>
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

function TeamComparison({
  data,
  audience,
}: {
  data: TeamResultsPageData;
  audience: TeamResultsAudience;
}) {
  const average = data.programOverview?.overall.average ?? null;
  const rows: { key: string; name: string; score: number | null; pending: boolean; percent: number | null }[] = [
    ...data.teams.map((team) => ({
      key: team.periodId,
      name: team.teamName,
      score: team.overall,
      pending: false,
      // Katılım: program ekibinde görevlerden, direktörde get_team_participation RPC'sinden gelir.
      percent: data.participationByPeriod?.[team.periodId]?.percent ?? null,
    })),
    ...(data.pendingTeams ?? []).map((team) => ({
      key: `t${team.teamId}`,
      name: team.teamName,
      score: null,
      pending: true,
      percent: null,
    })),
  ];
  return (
    <SectionCard
      title="Ekip karşılaştırması"
      description={audience === "director" ? "Ekip ortalaması · kesikli çizgi program ortalaması" : "Genel puan · kesikli çizgi program ortalaması"}
    >
      <div className="relative flex flex-col gap-3.5">
        {rows.map((row, index) => (
          <div key={row.key} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold">{row.name}</span>
              {row.pending ? (
                <span
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-button)] bg-[repeating-linear-gradient(135deg,var(--bg-muted)_0_5px,var(--bg-surface)_5px_10px)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
                  title="Bu ekibin sonuçları henüz yayımlanmadı"
                >
                  <Clock aria-hidden="true" className="size-3.5" /> Yayımlanmadı
                </span>
              ) : row.score === null ? (
                <span className="text-[var(--text-secondary)]">{NOT_CALCULATED}</span>
              ) : (
                <span className="tabular-nums">
                  {row.percent !== null && <span className="text-[var(--text-secondary)]">%{row.percent} katılım · </span>}
                  <b>{formatScore(row.score)}</b>
                </span>
              )}
            </div>
            {row.pending ? (
              <div
                aria-hidden="true"
                className="h-3 rounded-[var(--radius-button)] bg-[repeating-linear-gradient(135deg,var(--bg-muted)_0_5px,var(--bg-card)_5px_10px)]"
              />
            ) : (
              <MeterBar percent={scorePercent(row.score)} size="lg" color={TEAM_BAR_COLORS[index % TEAM_BAR_COLORS.length]} />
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

function SprintTrend({ data }: { data: TeamResultsPageData }) {
  const trend = data.sprintTrend ?? [];
  const valid = trend.filter((point) => point.average !== null);
  return (
    <SectionCard title="Sprint trendi" description="Program genel puanı">
      {valid.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">Henüz veri yok</p>
      ) : (
        <LineChart
          label="Program genel puanı, sprintlere göre"
          labels={trend.map((point) => point.name)}
          series={[{ name: "Genel puan", color: "var(--accent-default)", values: trend.map((point) => point.average) }]}
          min={1}
          max={5}
        />
      )}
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

function TeamDetail({
  team,
  teams,
  sprintId,
  participation,
}: {
  team: TeamScore;
  teams: TeamScore[];
  sprintId: number;
  participation: TeamParticipation | null;
}) {
  const hiddenSources = RELATIONS.filter((relation) =>
    team.competencies.every((c) => c.relations.find((cell) => cell.relation === relation)?.score == null),
  );
  const radarSeries = RELATIONS.filter((relation) => !hiddenSources.includes(relation)).map((relation) => ({
    name: RATER_TYPE_LABELS[relation],
    color: RELATION_COLORS[relation],
    values: team.competencies.map((c) => c.relations.find((cell) => cell.relation === relation)?.score ?? null),
  }));
  return (
    <section className="flex flex-col gap-4" aria-labelledby="team-detail-heading">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="team-detail-heading" className="text-h2">
          Ekip detayı
        </h2>
        <nav aria-label="Ekip seçimi" className="flex flex-wrap gap-2">
          {teams.map((item) => (
            <Link
              key={item.periodId}
              href={hrefFor(sprintId, item.teamId)}
              aria-current={item.periodId === team.periodId ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center rounded-[var(--radius-button)] border px-3.5 text-[13px] font-medium transition-colors",
                item.periodId === team.periodId
                  ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)] font-semibold text-[var(--text-on-inverse)]"
                  : "border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] shadow-[var(--shadow-rest)] hover:border-[color-mix(in_srgb,var(--accent-default)_55%,var(--border-card))] hover:bg-[var(--accent-subtle)] hover:text-[var(--text-primary)]",
              )}
            >
              {item.teamName}
            </Link>
          ))}
        </nav>
      </div>

      {hiddenSources.length > 0 && team.competencies.length > 0 && (
        <p className="flex items-start gap-2 rounded-[var(--radius-card)] border-l-[3px] border-[var(--accent-default)] bg-[var(--accent-subtle)] px-4 py-3 text-sm">
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            Bu ekipte <b>4 kaynaktan {hiddenSources.length} tanesinde</b> geçerli puan yok: anonimlik eşiğinin altında kaldı ya
            da değerlendirme yapılmadı. Bir kaynağın görünmesi için en az <b>3 değerlendiren</b> gerekir.
          </span>
        </p>
      )}

      {team.competencies.length === 0 ? (
        <SectionCard title={team.teamName}>
          <p className="text-sm text-[var(--text-secondary)]">Bu ekip için yetkinlik sonucu yok.</p>
        </SectionCard>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_2fr]">
          <SectionCard
            title="Değerlendiren gruplarına göre"
            description={
              radarSeries.length < 2
                ? "Karşılaştırma için yeterli kaynak yok"
                : "Kör noktalar: öz değerlendirme ile diğerleri arasındaki fark"
            }
          >
            <Radar
              label={`${team.teamName} değerlendiren gruplarına göre yetkinlik puanları`}
              axes={team.competencies.map((c) => c.name)}
              series={radarSeries}
            />
            <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
              {RELATIONS.map((relation) => (
                <li key={relation} className={cn("inline-flex items-center gap-1.5", hiddenSources.includes(relation) && "opacity-40")}>
                  <i aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: RELATION_COLORS[relation] }} />
                  {RATER_TYPE_LABELS[relation]}
                </li>
              ))}
            </ul>
          </SectionCard>

          <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
            <h3 className="sr-only">{team.teamName}</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 bg-[var(--bg-card)]">Yetkinlik</TableHead>
                  {RELATIONS.map((relation) => (
                    <TableHead key={relation} numeric>
                      <span className="inline-flex items-center gap-1.5">
                        <i aria-hidden="true" className="size-2 rounded-full" style={{ background: RELATION_COLORS[relation] }} />
                        {RATER_TYPE_LABELS[relation]} {SCALE}
                      </span>
                    </TableHead>
                  ))}
                  <TableHead className="min-w-36">Öz – diğerleri</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {team.competencies.map((competency) => {
                  const self = competency.relations.find((cell) => cell.relation === "self")?.score ?? null;
                  const others = competency.relations.filter((cell) => cell.relation !== "self").map((c) => c.score);
                  const gap = selfVsOthersGap(self, others);
                  return (
                    <TableRow key={competency.competencyId}>
                      <TableCell className="sticky left-0 bg-[var(--bg-surface)] font-semibold">{competency.name}</TableCell>
                      {competency.relations.map((cell) => (
                        <TableCell key={cell.relation} numeric>
                          <HeatCell
                            score={cell.score}
                            text={cell.score === null ? "" : formatScore(cell.score)}
                            empty={NOT_CALCULATED}
                          />
                        </TableCell>
                      ))}
                      <TableCell>
                        <GapBar gap={gap} text={gap === null ? "—" : signed(gap)} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-[var(--border-default)] px-4 py-3 text-sm text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <i aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--accent-default)]" />
                Kendini daha yüksek görüyor
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--status-info-fg)]" />
                Kendini daha düşük görüyor
              </span>
              {/* Görev (assignments) verisinden: tamamlamış farklı değerlendiren ve tamamlanma oranı. */}
              <span className="ml-auto tabular-nums">{participationLabel(participation)}</span>
            </div>
          </div>
        </div>
      )}
    </section>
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
  teamParam = null,
  programLevel,
  programLevelLink,
}: {
  data: TeamResultsPageData;
  audience?: TeamResultsAudience;
  teamParam?: number | null;
  /** Seçili dönem için yeniden kullanılabilir ProgramLevelCard (izin kontrolü sayfada). */
  programLevel?: React.ReactNode;
  /** Program ekibi üst çubuğunda /program-seviyesi bağlantısı. */
  programLevelLink?: React.ReactNode;
}) {
  const header = (
    <PageHeader
      title={
        <>
          Ekip sonuçları
          <InfoTip
            text={
              audience === "director"
                ? "Direktörlük yalnızca toplu sonucu görür: program ve ekip ortalamaları. Kişi ve değerlendirici bazında puan gösterilmez."
                : "Sonucu yayımlanmış ekipler gösterilir. Puanlar yalnızca geçerli puanı olan katılımcılardan hesaplanır; eksik ya da eşik nedeniyle gizlenen puanlar sıfır sayılmaz."
            }
          />
        </>
      }
      description={
        audience === "director"
          ? "Yayımlanmış ekiplerin program ve ekip ortalamaları."
          : "Yayımlanmış ekiplerin yetkinlik puanları ve değerlendiren grubu kırılımları."
      }
      actions={
        <>
          {audience === "program" && programLevelLink}
          {data.selectedSprint && <SprintSwitch data={data} />}
          {data.selectedSprint && <PrintButton />}
        </>
      }
    />
  );

  if (data.selectedSprint === null) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <EmptyState icon={<Users />} role="status" title="Gösterilecek ekip sonucu yok" description={TEAM_RESULTS_MESSAGES.noPublished} />
      </div>
    );
  }

  const sprintId = data.selectedSprint.id;
  const average = data.programOverview?.overall.average ?? null;

  if (audience === "director") {
    const best = data.teams
      .filter((team) => team.overall !== null)
      .toSorted((a, b) => (b.overall ?? 0) - (a.overall ?? 0))[0];
    return (
      <div className="flex flex-col gap-5">
        {header}
        <p className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-[color-mix(in_srgb,var(--status-info-fg)_25%,transparent)] bg-[color-mix(in_srgb,var(--status-info-fg)_8%,var(--bg-surface))] p-3.5 text-sm">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--status-info-fg)]" />
          <span>
            Bu ekranda yalnızca <b>ortalamalar</b> var. Kişi sonuçları, yorumlar ve kimin kimi değerlendirdiği direktörlüğe
            gösterilmez.
          </span>
        </p>
        <div className="grid gap-5 lg:grid-cols-3">
          <ProgramCard data={data} />
          {programLevel ?? (
            <SectionCard title="Program seviyesi" description={`${data.selectedSprint.name} · dönem başına bir seviye`} tone="accent">
              <p className="text-sm text-[var(--text-secondary)]">Henüz veri yok</p>
            </SectionCard>
          )}
          <SprintTrend data={data} />
        </div>
        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <TeamComparison data={data} audience="director" />
          <div className="flex flex-col gap-5">
            <KpiCard
              label="En yüksek ekip"
              icon={<Star />}
              tone="success"
              value={best ? best.teamName : "—"}
              hint={
                best && best.overall !== null && average !== null
                  ? `${formatScore(best.overall)} · program ortalamasının ${formatScore(Math.abs(best.overall - average))} ${best.overall >= average ? "üstünde" : "altında"}`
                  : undefined
              }
            />
            <StrengthCards data={data} />
          </div>
        </div>
        <CompetencyTeamHeatmap data={data} />
      </div>
    );
  }

  const selectedTeam = data.teams.find((team) => team.teamId === teamParam) ?? data.teams[0];
  return (
    <div className="flex flex-col gap-5">
      {header}
      <div className="grid gap-5 lg:grid-cols-3">
        <ProgramCard data={data} />
        <TeamComparison data={data} audience="program" />
        <SprintTrend data={data} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <ProgramCompetencyBars data={data} />
        <div className="flex flex-col gap-5">
          {programLevel}
          <StrengthCards data={data} />
        </div>
      </div>
      {selectedTeam && (
        <TeamDetail
          team={selectedTeam}
          teams={data.teams}
          sprintId={sprintId}
          participation={data.participationByPeriod?.[selectedTeam.periodId] ?? null}
        />
      )}
    </div>
  );
}
