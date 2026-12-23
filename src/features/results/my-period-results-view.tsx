// Server Component for a participant's published period results ("/sonuclarim/[periodId]", US 3.2.2).
// Pure presentation: all threshold masking, identity stripping, and comment shuffling happen on the server
// inside load-my-results.ts and rater-identity.ts.
import { ChartColumn, ChevronDown, SearchX } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PERIOD_STATUS_META } from "@/lib/status-labels";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import { cn } from "@/lib/utils";

import { formatScore, RELATIONS } from "./calculate-results";
import type {
  MyCommentGroup,
  MyCompetencyResultView,
  MyPeriodResultView,
  MyRelationCell,
} from "./load-my-results";
import { RELATION_LABELS } from "./load-results";
import { BackLink } from "@/components/ui-kit/back-link";
import { RadarLegend, type RadarSeries } from "@/components/ui-kit/radar";
import { RadarOrBars } from "@/components/ui-kit/radar-or-bars";
import { RATER_COLORS } from "@/lib/ui-kit/chart-colors";

import { MyCommentTabs, type MyCommentItem } from "./my-comment-tabs";
import { MyCompetencyChart } from "./my-competency-chart";
import { buildCompetencyChartData } from "./my-competency-chart-data";
import { SELF_GAP_ALIGNED_LABEL, SELF_GAP_LABELS } from "./self-gap";

export function formatUpdatedAt(value: string): string {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  }).format(new Date(value));
}

/** "360° Değerlendirme · Sprint 3 ara değerlendirme" → programme "360° Değerlendirme", sprint the rest. */
export function splitPeriodTitle(title: string): { program: string | null; sprint: string } {
  const parts = title.split(" · ").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return { program: null, sprint: title };
  return { program: parts[0]!, sprint: parts.slice(1).join(" · ") };
}

export function MyPeriodResultsView({
  data,
  summary,
}: {
  data: MyPeriodResultView;
  /** Shown under the page heading, above the scores (US 3.3.1: overall period score). */
  summary?: React.ReactNode;
}) {
  const publishedBadge = PERIOD_STATUS_META.published;
  const title = splitPeriodTitle(data.period.title);

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-3">
        <BackLink href="/sonuclarim">Sonuçlarıma dön</BackLink>

        {/* Efe (23 Ara): the heading is the sprint only (it was cut short); the programme sits small beneath. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words">{title.sprint}</h1>
            {title.program ? <p className="mt-1 text-sm text-[var(--text-secondary)]">{title.program}</p> : null}
          </div>
          <Badge
            variant={publishedBadge.variant}
            className={publishedBadge.className}
          >
            {publishedBadge.label}
          </Badge>
        </div>

        {/* US 3.1.4 AC4: yayımlanmış sonuç düzeltme sonrası değiştiyse güncellenme tarihi. */}
        {data.period.updatedAt && (
          <p className="text-sm text-[var(--text-secondary)]">
            Güncellendi: {formatUpdatedAt(data.period.updatedAt)}
          </p>
        )}

      </div>

      <MyPeriodResultsBody data={data} summary={summary} />
    </div>
  );
}

/**
 * Body of a published period's results: overall score (summary), raters radar
 * with self-gap labels, competency × relation table and comments. Shared by
 * "/sonuclarim" (selected period) and "/sonuclarim/[periodId]".
 */
export function MyPeriodResultsBody({
  data,
  summary,
}: {
  data: MyPeriodResultView;
  summary?: React.ReactNode;
}) {
  return (
    <div className="flex w-full flex-col gap-6">
        {/* design-rules.md Section 1.5 & Section 6: anonymity rule must remain visible. */}
        <p className="rounded-[var(--radius-card)] border-l-[3px] border-[var(--accent-default)] bg-[var(--accent-subtle)] px-4 py-3 text-sm text-[var(--text-primary)]">
          <span
            className="font-semibold text-[var(--status-info-fg)]"
            aria-hidden="true"
          >
            ⓘ{" "}
          </span>
          Akran değerlendirmeleri kimlik gizlenerek tek ortalama olarak
          paylaşılır; kimin hangi puanı verdiği gösterilmez.
        </p>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5">{summary}</div>
        {data.competencies.length > 0 && (
          <RatersRadarCard data={data} className="lg:col-span-2" />
        )}
      </div>

      {data.competencies.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="Sonuç bulunamadı"
          description={SYSTEM_MESSAGES.noEvaluation}
        />
      ) : (
        <>
          <section
            aria-labelledby="competency-scores-heading"
            className="flex flex-col gap-3"
          >
            <h2 id="competency-scores-heading">Yetkinlik puanları</h2>
            {/* US 3.3.1 AC1: the same scores as a chart, above the table. */}
            <details className="group text-sm">
              {/* Looks like a button (Efe); <details> keeps it working without JS. */}
              <summary
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "w-fit cursor-pointer list-none gap-2 [&::-webkit-details-marker]:hidden",
                )}
              >
                <ChartColumn aria-hidden="true" className="size-4" />
                <span className="group-open:hidden">Çubuk grafik olarak gör</span>
                <span className="hidden group-open:inline">Grafiği gizle</span>
                <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
              </summary>
              <MyCompetencyChart rows={buildCompetencyChartData(data)} />
            </details>
            {/* Prototype .tblwrap: bordered card around the table. */}
            <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Yetkinlik</TableHead>
                    {RELATIONS.map((relation) => (
                      <TableHead key={relation}>
                        {RELATION_LABELS[relation]} (1–5)
                      </TableHead>
                    ))}
                    <TableHead>Kendi puanın ve diğerleri</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.competencies.map((competency) => (
                    <TableRow key={competency.id} className="h-auto align-top">
                      <TableCell className="font-semibold">{competency.name}</TableCell>
                      {competency.relations.map((cell) => (
                        <TableCell key={cell.relation}>
                          <MyRelationScoreCell cell={cell} />
                        </TableCell>
                      ))}
                      <TableCell>
                        {/* US 3.1.3 AC4: yalnızca etiket; fark değeri, sıralama ya da seviye gösterilmez.
                            Hesaplanıp eşik altında kalırsa "Uyumlu"; hesaplanamadıysa (öz ya da dış puan yok) "—". */}
                        {competency.selfGapLabel ? (
                          <Badge variant={competency.selfGapLabel === "blindSpot" ? "warning" : "info"}>
                            {SELF_GAP_LABELS[competency.selfGapLabel]}
                          </Badge>
                        ) : competency.selfGapAligned ? (
                          <Badge variant="success">{SELF_GAP_ALIGNED_LABEL}</Badge>
                        ) : (
                          <span className="text-sm text-[var(--text-secondary)]">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          <MyCommentsSection competencies={data.competencies} />
        </>
      )}
    </div>
  );
}

/** Radar of the four relations with the self-gap labels; also on the summary tab of a single period. */
export function RatersRadarCard({ data, className }: { data: MyPeriodResultView; className?: string }) {
  return (
    <section
      aria-labelledby="raters-radar-heading"
      className={cn(
        "flex flex-col rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-[22px] shadow-[var(--shadow-card)]",
        className,
      )}
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="raters-radar-heading" className="text-h3">
            Sen ve değerlendirenler
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">İlişki türüne göre yetkinlik puanların</p>
        </div>
        <RadarLegend series={radarSeries(data)} />
      </div>
      {/* REV6: the radar takes the larger column and the card's free height; the notes sit centred beside it. */}
      <div className="grid flex-1 items-center gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* KAT 4: with fewer than 3 competencies the radar falls back to bars. */}
        <RadarOrBars
          axes={data.competencies.map((c) => c.name)}
          series={radarSeries(data)}
          size={460}
          label="İlişki türüne göre yetkinlik puanları; değerler aşağıdaki tabloda"
        />
        <ul className="grid content-center gap-2.5">
          {data.competencies
            .filter((c) => c.selfGapLabel)
            .map((c) => (
              <li
                key={c.id}
                className={
                  c.selfGapLabel === "blindSpot"
                    ? "flex items-center gap-3 rounded-[var(--radius-card)] bg-[var(--accent-subtle)] px-3 py-2.5"
                    : "flex items-center gap-3 rounded-[var(--radius-card)] bg-[color-mix(in_srgb,var(--status-success-fg)_10%,var(--bg-surface))] px-3 py-2.5"
                }
              >
                <div className="flex-1">
                  <p className="text-sm font-semibold">{c.name}</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {c.selfGapLabel === "blindSpot"
                      ? "Kendini akran ve mentordan yüksek görüyorsun"
                      : "Akran ve mentor seni daha güçlü görüyor"}
                  </p>
                </div>
                <Badge variant={c.selfGapLabel === "blindSpot" ? "warning" : "info"}>
                  {SELF_GAP_LABELS[c.selfGapLabel!]}
                </Badge>
              </li>
            ))}
          {data.competencies.every((c) => !c.selfGapLabel) && (
            <li className="rounded-[var(--radius-card)] bg-[var(--bg-card)] px-3 py-2.5 text-sm text-[var(--text-secondary)]">
              Öz değerlendirmen diğerleriyle uyumlu.
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

function MyRelationScoreCell({ cell }: { cell: MyRelationCell }) {
  if (cell.status === "insufficient_responses") {
    return (
      <span className="text-sm text-[var(--text-secondary)]">
        {SYSTEM_MESSAGES.insufficientResponses}
      </span>
    );
  }

  if (cell.status === "no_evaluation" || cell.score === null) {
    return (
      <span className="text-sm text-[var(--text-secondary)]">
        {SYSTEM_MESSAGES.noEvaluation}
      </span>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="rounded bg-[color-mix(in_srgb,var(--accent-default)_calc(var(--score-pct)*0.6),var(--bg-page))] px-2 py-0.5 font-semibold tabular-nums"
          style={
            {
              "--score-pct": `${Math.round((cell.score / 5) * 100)}%`,
            } as React.CSSProperties
          }
        >
          {formatScore(cell.score)}
        </span>
      </div>
      {cell.raterCount !== null ? (
        <span className="text-xs text-[var(--text-secondary)] tabular-nums">
          {cell.raterCount} değerlendirici
        </span>
      ) : null}
      {cell.raters.length > 0 ? (
        <ul className="text-xs text-[var(--text-primary)]">
          {cell.raters.map((rater, index) => (
            <li key={`${rater.raterName}-${index}`} className="tabular-nums">
              {rater.raterName}:{" "}
              {rater.score === null ? "—" : formatScore(rater.score)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function MyCommentsSection({
  competencies,
}: {
  competencies: readonly MyCompetencyResultView[];
}) {
  const withComments = competencies.filter((c) => c.comments.length > 0);
  if (withComments.length === 0) return null;

  return (
    <section
      aria-labelledby="my-comments-heading"
      className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-[22px] shadow-[var(--shadow-card)]"
    >
      <div>
        <h2 id="my-comments-heading" className="text-h3">
          Yorumlar
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Akran yorumları anonimdir; mentor ve program ekibi yorumları adıyla gösterilir.
        </p>
      </div>
      <MyCommentTabs items={commentItems(withComments)} />
    </section>
  );
}

/** Flat, serialisable comment cards for the tabs (sources are already masked on the server). */
export function commentItems(competencies: readonly MyCompetencyResultView[]): MyCommentItem[] {
  return competencies.flatMap((competency) =>
    competency.comments.flatMap((group, groupIndex) =>
      group.texts.map((text, textIndex) => ({
        key: `${competency.id}-${group.relation}-${groupIndex}-${textIndex}`,
        text,
        kind: group.kind,
        source: commentSource(group),
        competencyName: competency.name,
        borderColor: RATER_COLORS[group.relation],
      })),
    ),
  );
}

/** Who wrote a comment: peer and self have no name (anonymity, AGENTS.md §6); mentor and program team do. */
export function commentSource(group: Pick<MyCommentGroup, "relation" | "raterName">): string {
  if (group.relation === "teammate") return "Akran · anonim";
  const label = RELATION_LABELS[group.relation];
  return group.raterName ? `${label} · ${group.raterName}` : label;
}

/** Radar serileri: her ilişki için yetkinlik puanları; gizli/eksik puan null. */
function radarSeries(data: MyPeriodResultView): RadarSeries[] {
  return RELATIONS.map((relation) => ({
    name: RELATION_LABELS[relation],
    color: RATER_COLORS[relation],
    dashed: relation === "self",
    values: data.competencies.map((c) => {
      const cell = c.relations.find((r) => r.relation === relation);
      return cell && cell.status === "scored" ? cell.score : null;
    }),
  }));
}
