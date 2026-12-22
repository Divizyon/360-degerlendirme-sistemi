// Server Component for "/sonuclarim/karsilastir" (US 3.3.4, US 7.1.1;
// redesign BUGRA-UI-01). Pure presentation: the comparison and masking are
// done on the server (compare-my-periods.ts, load-my-results.ts), nothing here
// makes a new score. The period pickers are links (PeriodSelect) that keep the
// scroll position; the relation chips filter the table in place (rev29).
import { ArrowDown, ArrowUp, GitCompareArrows, Layers, Target, TrendingUp } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";

import { KpiCard } from "@/components/ui-kit/kpi-card";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { Radar, RadarLegend } from "@/components/ui-kit/radar";

import { formatScore, type Relation } from "./calculate-results";
import {
  changeDirection,
  describeChange,
  type MyComparisonCell,
  type MyPeriodComparison,
} from "./compare-my-periods";
import { ChangeBars } from "./change-visuals";
import { summarizeChanges, type ChangeItem } from "./change-summary";
import { beforeAfterRadar } from "./comparison-radar";
import { countCommonCompetencies, orderPickerPeriods, type OverallTrendPoint } from "./comparison-overview";
import { EVALUATION_TYPE_LABELS, RELATION_LABELS } from "./load-results";
import type { MyRelationStatus } from "./load-my-results";
import type { MyComparisonPageData } from "./my-comparison-data";
import {
  ChangeBadge,
  COMPARISON_MESSAGES,
  COMPARISON_PATH,
  formatOptionalScore,
  type HiddenParam,
  isShown,
  RELATION_PARAM,
  type RelationFilter,
  SignedDifference,
} from "./comparison-cells";
import { CompetencyComparisonTable } from "./competency-comparison-table";
import { OverallTrendChart } from "./overall-trend-chart";

/** Inventory progress is a separate screen (US 9.2.1); linked from here like the prototype's "Başlangıç". */
export const MY_INVENTORY_PROGRESS_PATH = "/sonuclarim/envanter-gelisimi";
export const FIRST_PERIOD_PARAM = "ilk";
export const SECOND_PERIOD_PARAM = "ikinci";
// Shared with the client competency table (comparison-cells.tsx); re-exported for the page and tests.
export { COMPARISON_MESSAGES, COMPARISON_PATH, RELATION_PARAM };


const DATE_FORMATTER = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "long",
  timeZone: "Europe/Istanbul",
});

export function MyComparisonView({ data }: { data: MyComparisonPageData }) {
  const publishedAt = new Map(data.periods.map((period) => [period.id, period.publishedAt ?? null]));

  return (
    <section className="flex w-full flex-col gap-5" aria-labelledby="comparison-heading">
      <PageHeader
        titleId="comparison-heading"
        title="Karşılaştırma"
        description="İki dönemi seç, yetkinliklerindeki değişimi gör. Başlangıç envanteriyle karşılaştırma Envanter gelişimi ekranındadır."
        actions={
          <Link href={MY_INVENTORY_PROGRESS_PATH} className={buttonVariants({ variant: "outline" })}>
            Envanter gelişimi
          </Link>
        }
      />

      {data.notEnoughPeriods ? (
        <EmptyState
          icon={<GitCompareArrows />}
          title={COMPARISON_MESSAGES.notEnoughPeriods}
          description="İkinci dönemin sonuçları yayımlandığında dönemlerinizi burada karşılaştırabilirsiniz."
          action={
            <Link href="/sonuclarim" className={buttonVariants({ variant: "ghost" })}>
              Sonuçlarıma git
            </Link>
          }
        />
      ) : (
        <>
          <PeriodPickers data={data} />
          {data.samePeriodChosen && (
            <StatusMessage variant="info">{COMPARISON_MESSAGES.samePeriod}</StatusMessage>
          )}
          {data.comparison && (
            <PeriodComparisonResult
              comparison={data.comparison}
              trend={data.trend}
              publishedAt={{
                first: publishedAt.get(data.comparison.first.id) ?? null,
                second: publishedAt.get(data.comparison.second.id) ?? null,
              }}
              relationFilter={{
                selected: data.relation,
                keep: [
                  { name: FIRST_PERIOD_PARAM, value: data.firstId },
                  { name: SECOND_PERIOD_PARAM, value: data.secondId },
                ],
              }}
            />
          )}
        </>
      )}
    </section>
  );
}

/**
 * Two period pickers (Efe rev29, shared PeriodSelect): "Karşılaştırılan dönem"
 * (○) and "Dönem" (●). Any published period can be chosen except the one on
 * the other side; the usual side is offered first (older for ○, newer for ●)
 * without forcing it. The page orders the pair older first, so the difference
 * is always newer − older (AC3) and ○ is the older one. Each link keeps the
 * other choice and the relation filter.
 */
function PeriodPickers({ data }: { data: MyComparisonPageData }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <PeriodPicker
            side="first"
            label="Karşılaştırılan dönem"
            name={FIRST_PERIOD_PARAM}
            otherId={data.secondId}
            keep={[
              { name: SECOND_PERIOD_PARAM, value: data.secondId },
              { name: RELATION_PARAM, value: data.relation },
            ]}
            periods={data.periods}
            selectedId={data.firstId}
          />
          <PeriodPicker
            side="second"
            label="Dönem"
            name={SECOND_PERIOD_PARAM}
            otherId={data.firstId}
            keep={[
              { name: FIRST_PERIOD_PARAM, value: data.firstId },
              { name: RELATION_PARAM, value: data.relation },
            ]}
            periods={data.periods}
            selectedId={data.secondId}
          />
        </div>
        <p className="text-sm text-[var(--text-secondary)]">
          Yalnız yayımlanmış dönemler listelenir. Eski dönem ○, yeni dönem ● ile gösterilir; fark = yeni − eski.
        </p>
      </CardContent>
    </Card>
  );
}

function PeriodPicker({
  side,
  label,
  name,
  otherId,
  keep,
  periods,
  selectedId,
}: {
  side: "first" | "second";
  label: string;
  name: string;
  otherId: string | null;
  keep: HiddenParam[];
  /** Newest first. */
  periods: MyComparisonPageData["periods"];
  selectedId: string | null;
}) {
  return (
    <div className="flex items-center gap-2">
      <Dot variant={side} />
      <PeriodSelect
        label={label}
        selectedId={selectedId}
        options={orderPickerPeriods(periods, otherId, side).map(({ period, taken }) => {
          const query = new URLSearchParams();
          for (const param of keep) if (param.value) query.set(param.name, param.value);
          query.set(name, period.id);
          return {
            id: period.id,
            label: period.title,
            description: taken
              ? "Diğer tarafta seçili"
              : period.publishedAt
                ? `Yayımlandı: ${formatPublishedDate(period.publishedAt)}`
                : null,
            href: `${COMPARISON_PATH}?${query}`,
            // The same period cannot be on both sides.
            disabled: taken,
          };
        })}
      />
    </div>
  );
}

/** Short publish date for the picker, e.g. "30 May 2025". */
function formatPublishedDate(value: string): string {
  return new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: "Europe/Istanbul" }).format(new Date(value));
}

/**
 * The comparison of two periods: summary cards, the overall score line (when
 * given), the type scores and the competency table (US 7.1.1 AC2, AC3). Takes
 * an already built comparison, so a mentor screen can reuse it in mentor mode
 * (planned in T7.3.1; nothing else imports it yet): masking is done in compareMyPeriods.
 */
export function PeriodComparisonResult({
  comparison,
  trend = [],
  publishedAt,
  relationFilter,
}: {
  comparison: MyPeriodComparison;
  /** Overall score across periods; the line is drawn with two points or more. */
  trend?: readonly OverallTrendPoint[];
  publishedAt?: { first: string | null; second: string | null };
  /** Relation chips above the competency table; left out on screens without them. */
  relationFilter?: RelationFilter;
}) {
  if (
    comparison.rows.length === 0 &&
    comparison.overall === null &&
    comparison.types.length === 0
  ) {
    return (
      <EmptyState
        icon={<GitCompareArrows />}
        title="Karşılaştırılacak sonuç bulunamadı"
        description="Seçilen dönemlerde puan yok."
      />
    );
  }

  // A line needs two periods and at least one score; with none it is only the gap list.
  const showTrend = trend.length >= 2 && trend.some((point) => point.score !== null);
  const showTypes = comparison.types.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <SummaryCards comparison={comparison} publishedAt={publishedAt} selected={relationFilter?.selected ?? null} />

      {(showTrend || showTypes) && (
        <div className={showTrend && showTypes ? "grid gap-5 xl:grid-cols-2" : "grid gap-5"}>
          {showTrend && (
            <Card>
              <CardHeader>
                <CardTitle as="h2">Dönemler boyunca genel puan</CardTitle>
                <CardDescription>Yayımlanmış dönemler · puan 0–5</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <OverallTrendChart points={trend} />
                <TrendGaps points={trend} />
              </CardContent>
            </Card>
          )}
          {showTypes && <TypeScoresCard comparison={comparison} />}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <BeforeAfterCard comparison={comparison} selected={relationFilter?.selected ?? null} />
        <ChangeBars
          title="Yetkinlik bazında değişim"
          description={`${comparison.first.title} → ${comparison.second.title}`}
          items={changeItemsOf(comparison, relationFilter?.selected)}
        />
      </div>

      <CompetencyComparisonTable comparison={comparison} relationFilter={relationFilter} />
    </div>
  );
}

/** Fark çubukları için öğeler: seçili ilişki varsa yalnız o, yoksa her ilişki ayrı satır. */
function changeItemsOf(comparison: MyPeriodComparison, selected?: Relation | null): ChangeItem[] {
  const cells = comparison.rows.flatMap((row) =>
    row.cells.filter(isShown).map((cell) => ({ name: row.competencyName, cell })),
  );
  const chosen = selected ? cells.filter(({ cell }) => cell.relation === selected) : cells;
  const relations = new Set(chosen.map(({ cell }) => cell.relation));
  return chosen.map(({ name, cell }) => ({
    label: relations.size > 1 ? `${name} · ${RELATION_LABELS[cell.relation]}` : name,
    difference: cell.difference,
  }));
}

/**
 * Prototype KPI row (PAGES.kkars): Genel değişim · En çok gelişen · Ortak yetkinlik.
 * Every number is already computed on the server (compare-my-periods.ts); "En çok
 * gelişen" is the largest shown difference, no new score is made here.
 * "Seviye A → B" of the prototype is left out: the participant's level is not loaded.
 */
function SummaryCards({
  comparison,
  publishedAt,
  selected,
}: {
  comparison: MyPeriodComparison;
  publishedAt?: { first: string | null; second: string | null };
  selected: Relation | null;
}) {
  const overall = comparison.overall;
  const common = countCommonCompetencies(comparison);
  const best = summarizeChanges(changeItemsOf(comparison, selected)).best;
  const improved = best && best.difference !== null && best.difference > 0 ? best : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-5 md:grid-cols-3">
        <KpiCard
          tone="info"
          icon={<Target />}
          label="Genel değişim"
          value={
            <span className="tabular-nums">
              <OverallScoreText score={overall?.first ?? null} /> → <OverallScoreText score={overall?.second ?? null} />
            </span>
          }
          hint={
            overall && overall.difference !== null ? (
              <span className="inline-flex items-center gap-2">
                <SignedDifference difference={overall.difference} />
                <ChangeBadge cell={overall} />
              </span>
            ) : (
              <span>
                Fark hesaplanmadı: {overall?.reason ?? overallReason(overall ? overall.firstStatus : null)}
              </span>
            )
          }
        />
        <KpiCard
          tone="success"
          icon={<TrendingUp />}
          label="En çok gelişen"
          value={improved ? improved.label : "—"}
          hint={
            improved && improved.difference !== null ? (
              <SignedDifference difference={improved.difference} />
            ) : (
              "Artış olan yetkinlik yok"
            )
          }
        />
        <KpiCard
          tone="accent"
          icon={<Layers />}
          label="Ortak yetkinlik"
          value={common}
          hint="İki dönemde de puanı olan"
        />
      </div>
      {(publishedAt?.first || publishedAt?.second) && (
        <p className="text-sm text-[var(--text-secondary)]">
          {publishedAt?.first && (
            <>
              {comparison.first.title} yayım: <PublishedDate value={publishedAt.first} />
            </>
          )}
          {publishedAt?.first && publishedAt?.second ? " · " : null}
          {publishedAt?.second && (
            <>
              {comparison.second.title} yayım: <PublishedDate value={publishedAt.second} />
            </>
          )}
        </p>
      )}
    </div>
  );
}

/** "3,4" or "—" (never 0); the reason is written in the hint. */
function OverallScoreText({ score }: { score: number | null }) {
  return <>{score === null ? "—" : formatScore(score)}</>;
}

function overallReason(status: MyRelationStatus | null): string {
  return status === null
    ? COMPARISON_MESSAGES.overallNotLoaded
    : status === "insufficient_responses"
      ? COMPARISON_MESSAGES.overallHidden
      : COMPARISON_MESSAGES.overallNotComputed;
}

/**
 * Prototype "Önce / sonra" card: competencies of one relation, older period dashed.
 * Drawn only with at least three common competencies (comparison-radar.ts).
 */
function BeforeAfterCard({ comparison, selected }: { comparison: MyPeriodComparison; selected: Relation | null }) {
  const radar = beforeAfterRadar(comparison, selected);
  if (!radar) return null;
  const series = [
    { name: comparison.first.title, color: "var(--border-strong)", values: radar.first, dashed: true },
    { name: comparison.second.title, color: "var(--accent-default)", values: radar.second },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Önce / sonra</CardTitle>
        <CardDescription>
          {comparison.first.title} ve {comparison.second.title} · {RELATION_LABELS[radar.relation]} puanları
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Radar
          axes={radar.axes}
          series={series}
          label={`${comparison.first.title} ile ${comparison.second.title} yetkinlik puanları; değerler tabloda`}
        />
        <RadarLegend series={series} className="justify-center" />
      </CardContent>
    </Card>
  );
}

function PublishedDate({ value }: { value: string }) {
  return <time dateTime={value}>{DATE_FORMATTER.format(new Date(value))}</time>;
}

/** Periods on the line without a score, in words (the line has a gap there). */
function TrendGaps({ points }: { points: readonly OverallTrendPoint[] }) {
  const gaps = points.filter((point) => point.score === null);
  if (gaps.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1 text-sm text-[var(--text-secondary)]">
      {gaps.map((point) => (
        <li key={point.periodId}>
          {point.title}: —{" "}
          {point.status === "hidden"
            ? COMPARISON_MESSAGES.overallHidden.toLocaleLowerCase("tr")
            : point.status === "not_loaded"
              ? COMPARISON_MESSAGES.overallNotLoaded.toLocaleLowerCase("tr")
              : COMPARISON_MESSAGES.overallNotComputed.toLocaleLowerCase("tr")}
        </li>
      ))}
    </ul>
  );
}

/**
 * Evaluation type scores as a dumbbell chart (package "Öneri 1", awaiting PO):
 * one row per type, the older period as an open dot, the newer as a filled
 * dot, a line between them on a 0–5 scale. Shape, not only colour, tells the
 * periods apart; the values and the change are written on every row.
 */
function TypeScoresCard({ comparison }: { comparison: MyPeriodComparison }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Değerlendirme türleri</CardTitle>
        <CardDescription>Tür bazlı puan · akran puanı anonim ortalamadır</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ul className="flex flex-wrap gap-4 text-sm" aria-label="Grafik açıklaması">
          <li className="flex items-center gap-2">
            <Dot variant="first" />
            {comparison.first.title}
          </li>
          <li className="flex items-center gap-2">
            <Dot variant="second" />
            {comparison.second.title}
          </li>
        </ul>
        <ul className="flex flex-col divide-y divide-[var(--border-default)]">
          {comparison.types.map((type) => (
            <li key={type.type} className="flex flex-col gap-0.5 py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span className="font-semibold">
                  {EVALUATION_TYPE_LABELS[type.type] ?? type.type}
                </span>
                <span className="flex items-center gap-3 text-sm tabular-nums">
                  <span className="font-semibold">
                    {formatOptionalScore(type.first)} → {formatOptionalScore(type.second)}
                  </span>
                  <ChangeBadge cell={type} />
                </span>
              </div>
              {type.reason && (
                <span className="text-sm text-[var(--text-secondary)]">{type.reason}</span>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** Older period: open dot; newer period: filled dot (--chart-single). */
function Dot({ variant }: { variant: "first" | "second" }) {
  return (
    <span
      aria-hidden="true"
      className={
        variant === "first"
          ? "block size-3 rounded-full border-2 border-[var(--chart-single)] bg-[var(--bg-surface)]"
          : "block size-3 rounded-full border-2 border-[var(--chart-single)] bg-[var(--chart-single)]"
      }
    />
  );
}

/**
 * Signed difference with its direction in words: "+0,5 Artış", "−0,3 Azalış",
 * "0,0 Değişmedi" (US 7.1.1 AC3, Kararlar 5). Colour and an arrow only support
 * the text (design rules section 7); the arrow is hidden from screen readers.
 * Used by the progress page (US 3.3.5).
 */
export function DifferenceCell({ cell }: { cell: Pick<MyComparisonCell, "difference" | "reason"> }) {
  // The text comes from describeChange, the same as the chart row names.
  const text = describeChange(cell);
  if (cell.difference === null) return <>{text}</>;

  const direction = changeDirection(cell.difference);
  if (direction === "increase") {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-success-fg)] tabular-nums">
        <ArrowUp className="size-4 shrink-0" aria-hidden="true" />
        {text}
      </span>
    );
  }
  if (direction === "decrease") {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-error-fg)] tabular-nums">
        <ArrowDown className="size-4 shrink-0" aria-hidden="true" />
        {text}
      </span>
    );
  }
  return <span className="tabular-nums">{text}</span>;
}
