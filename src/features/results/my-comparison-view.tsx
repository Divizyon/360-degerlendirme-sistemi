// Server Component for "/sonuclarim/karsilastir" (US 3.3.4, US 7.1.1;
// redesign BUGRA-UI-01). Pure presentation: the comparison and masking are
// done on the server (compare-my-periods.ts, load-my-results.ts), nothing here
// makes a new score. The period pickers are plain GET forms, so they work
// without JavaScript.
import { ArrowDown, ArrowUp, GitCompareArrows, Layers, Target, TrendingUp } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { KpiCard } from "@/features/ui-kit/kpi-card";
import { PageHeader } from "@/features/ui-kit/page-header";
import { PeriodSelect } from "@/features/ui-kit/period-select";
import { Radar, RadarLegend } from "@/features/ui-kit/radar";
import { PERIOD_STATUS_META } from "@/lib/status-labels";

import { formatScore, RELATIONS, type Relation } from "./calculate-results";
import {
  CHANGE_LABELS,
  changeDirection,
  COMPARISON_REASONS,
  describeChange,
  formatDifference,
  type MyComparisonCell,
  type MyOverallComparison,
  type MyPeriodComparison,
} from "./compare-my-periods";
import { ChangeBars } from "./change-visuals";
import { summarizeChanges, type ChangeItem } from "./change-summary";
import { beforeAfterRadar } from "./comparison-radar";
import { countCommonCompetencies, type OverallTrendPoint } from "./comparison-overview";
import { NO_PROGRAM_TEAM_MESSAGE } from "./competency-map";
import { EVALUATION_TYPE_LABELS, RELATION_LABELS } from "./load-results";
import type { MyRelationStatus } from "./load-my-results";
import type { MyComparisonPageData } from "./my-comparison-data";
import { OverallTrendChart } from "./overall-trend-chart";

export const COMPARISON_PATH = "/sonuclarim/karsilastir";
/** Inventory progress is a separate screen (US 9.2.1); linked from here like the prototype's "Başlangıç". */
export const MY_INVENTORY_PROGRESS_PATH = "/sonuclarim/envanter-gelisimi";
export const FIRST_PERIOD_PARAM = "ilk";
export const SECOND_PERIOD_PARAM = "ikinci";
export const RELATION_PARAM = "iliski";

export const COMPARISON_MESSAGES = {
  notEnoughPeriods: "Karşılaştırma için en az iki yayımlanmış dönem gerekir.",
  samePeriod: "Karşılaştırmak için iki farklı dönem seçin.",
  noCommonCompetency:
    "Bu iki dönemde iki tarafta da puanı olan yetkinlik yok; yetkinlik farkı hesaplanmadı.",
  notComparable: "Karşılaştırılamaz",
  overallHidden: "Yeterli akran yanıtı olmadığı için gösterilmiyor",
  overallNotComputed: "Puan oluşmadı",
  overallNotLoaded: "Puan yüklenemedi",
} as const;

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
 * Two chip groups (design rules section 5: chips pick a period). "Önceki"
 * offers only periods older than the chosen "Sonraki" and the other way
 * round, so the difference is always newer − older (AC3). Each group is its
 * own GET form that carries the other choice in a hidden field.
 */
function PeriodPickers({ data }: { data: MyComparisonPageData }) {
  // Oldest first, left to right, like a timeline.
  const oldestFirst = [...data.periods].reverse();
  const indexOf = (id: string | null) => oldestFirst.findIndex((period) => period.id === id);
  const firstIndex = indexOf(data.firstId);
  const secondIndex = indexOf(data.secondId);

  return (
    <Card>
      <CardContent className="flex flex-col gap-5">
        <PeriodChipGroup
          label="Önceki dönem"
          name={FIRST_PERIOD_PARAM}
          hidden={[
            { name: SECOND_PERIOD_PARAM, value: data.secondId },
            { name: RELATION_PARAM, value: data.relation },
          ]}
          periods={oldestFirst}
          selectedId={data.firstId}
          isAllowed={(index) => secondIndex === -1 || index < secondIndex}
        />
        <PeriodChipGroup
          label="Sonraki dönem"
          name={SECOND_PERIOD_PARAM}
          hidden={[
            { name: FIRST_PERIOD_PARAM, value: data.firstId },
            { name: RELATION_PARAM, value: data.relation },
          ]}
          periods={oldestFirst}
          selectedId={data.secondId}
          isAllowed={(index) => firstIndex === -1 || index > firstIndex}
        />
        <p className="text-sm text-[var(--text-secondary)]">
          Yalnız yayımlanmış dönemler listelenir. Fark = sonraki − önceki.
        </p>
      </CardContent>
    </Card>
  );
}

function PeriodChipGroup({
  label,
  name,
  hidden,
  periods,
  selectedId,
  isAllowed,
}: {
  label: string;
  name: string;
  hidden: HiddenParam[];
  periods: MyComparisonPageData["periods"];
  selectedId: string | null;
  isAllowed: (index: number) => boolean;
}) {
  return (
    <PeriodSelect
      label={label}
      selectedId={selectedId}
      options={periods.map((period, index) => {
        const query = new URLSearchParams();
        for (const param of hidden) if (param.value) query.set(param.name, param.value);
        query.set(name, period.id);
        return {
          id: period.id,
          label: period.title,
          href: `${COMPARISON_PATH}?${query}`,
          disabled: period.id !== selectedId && !isAllowed(index),
        };
      })}
    />
  );
}

type HiddenParam = { name: string; value: string | null };

/** Carries the other choices of the page in a GET form; empty values are left out. */
function HiddenParams({ params }: { params: readonly HiddenParam[] }) {
  return params.map((param) =>
    param.value ? (
      <input key={param.name} type="hidden" name={param.name} value={param.value} />
    ) : null,
  );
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

      <CompetencyTable comparison={comparison} relationFilter={relationFilter} />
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
            <li key={type.type} className="flex flex-col gap-2 py-3">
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
              <DumbbellTrack cell={type} />
            </li>
          ))}
        </ul>
        <ScaleLabels />
      </CardContent>
    </Card>
  );
}

const SCALE_TICKS = [0, 1, 2, 3, 4, 5];

const scalePosition = (score: number) => `${(Math.min(Math.max(score, 0), 5) / 5) * 100}%`;

/** The 0–5 scale under the tracks, at the same positions as the tick lines. */
function ScaleLabels() {
  return (
    <div className="relative mx-1.5 h-4 text-xs text-[var(--text-secondary)]" aria-hidden="true">
      {SCALE_TICKS.map((tick) => (
        <span
          key={tick}
          className="absolute top-0 -translate-x-1/2 tabular-nums"
          style={{ left: scalePosition(tick) }}
        >
          {tick}
        </span>
      ))}
    </div>
  );
}

function DumbbellTrack({ cell }: { cell: MyOverallComparison }) {
  const at = scalePosition;
  const both = cell.first !== null && cell.second !== null;
  const low = both ? Math.min(cell.first ?? 0, cell.second ?? 0) : 0;
  const high = both ? Math.max(cell.first ?? 0, cell.second ?? 0) : 0;

  return (
    // The numbers are written next to the track, so the track itself is hidden from screen readers.
    // mx-1.5: half a dot on each side, so a dot at 0 or 5 is not cut off.
    <div className="relative mx-1.5 h-5" aria-hidden="true">
      {SCALE_TICKS.map((tick) => (
        <span
          key={tick}
          className="absolute inset-y-0 w-px bg-[var(--border-default)]"
          style={{ left: at(tick) }}
        />
      ))}
      {both && (
        <span
          className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-[var(--border-strong)]"
          style={{ left: at(low), width: `calc(${at(high)} - ${at(low)})` }}
        />
      )}
      {cell.first !== null && (
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: at(cell.first) }}>
          <Dot variant="first" />
        </span>
      )}
      {cell.second !== null && (
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: at(cell.second) }}>
          <Dot variant="second" />
        </span>
      )}
    </div>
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
 * Competency × relation scores of both periods with the difference and the
 * change in words (AC2–AC5). Relations with no score or hidden score on both
 * sides are left out; a row with a score on one side only is "Karşılaştırılamaz"
 * with the reason.
 */
function CompetencyTable({
  comparison,
  relationFilter,
}: {
  comparison: MyPeriodComparison;
  relationFilter?: RelationFilter;
}) {
  const shownRows = comparison.rows
    .map((row) => ({ ...row, cells: row.cells.filter(isShown) }))
    .filter((row) => row.cells.length > 0);
  // Relations that have a row at all, in RELATIONS order, for the chips.
  const relations = RELATIONS.filter((relation) =>
    shownRows.some((row) => row.cells.some((cell) => cell.relation === relation)),
  );
  const selected =
    relationFilter?.selected && relations.includes(relationFilter.selected)
      ? relationFilter.selected
      : null;
  const rows = shownRows
    .map((row) => ({
      ...row,
      cells: selected ? row.cells.filter((cell) => cell.relation === selected) : row.cells,
    }))
    .filter((row) => row.cells.length > 0);
  const hasCommon = countCommonCompetencies(comparison) > 0;
  // The header states its unit (design rules section 7); it wraps under the title so the table fits.
  const firstHeading = comparison.first.title;
  const secondHeading = comparison.second.title;

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Yetkinlik karşılaştırması</CardTitle>
        <CardDescription>
          Fark = sonraki − önceki. Fark 0&apos;dan büyükse artış, küçükse azalış, 0 ise
          değişmedi. Eksik ya da gizli puan için fark hesaplanmaz.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!hasCommon && (
          <StatusMessage variant="info">{COMPARISON_MESSAGES.noCommonCompetency}</StatusMessage>
        )}
        {relationFilter && relations.length > 1 && (
          <form method="get" action={COMPARISON_PATH}>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-semibold">İlişki</legend>
              <HiddenParams params={relationFilter.keep} />
              <div className="flex flex-wrap gap-2">
                {/* Empty value: the parameter is dropped and all relations show. */}
                <Chip type="submit" name={RELATION_PARAM} value="" selected={selected === null}>
                  Tümü
                </Chip>
                {relations.map((relation) => (
                  <Chip
                    key={relation}
                    type="submit"
                    name={RELATION_PARAM}
                    value={relation}
                    selected={selected === relation}
                  >
                    {RELATION_LABELS[relation]}
                  </Chip>
                ))}
                {/* Efe rev28: "Program ekibi" always shows; passive when neither period has its evaluation. */}
                {!relations.includes("program_team") && (
                  <Chip type="button" disabled aria-describedby="comparison-no-program-team">
                    {RELATION_LABELS.program_team}
                  </Chip>
                )}
              </div>
              {!relations.includes("program_team") && (
                <p id="comparison-no-program-team" className="text-sm text-[var(--text-secondary)]">
                  {NO_PROGRAM_TEAM_MESSAGE}
                </p>
              )}
            </fieldset>
          </form>
        )}
        {rows.length > 0 && (
          <>
            {/* From sm up: the table. Below sm: one card per competency (no sideways scrolling). */}
            <div className="hidden sm:block">
              <Table>
                <TableCaption className="sr-only">
                  {comparison.first.title} ile {comparison.second.title} dönemlerinin yetkinlik
                  puanları{selected ? ` (${RELATION_LABELS[selected]})` : ""}
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Yetkinlik</TableHead>
                    {!selected && <TableHead scope="col">İlişki</TableHead>}
                    <TableHead scope="col" numeric className="whitespace-normal">
                      <span className="whitespace-nowrap">{firstHeading}</span>{" "}
                      <span className="whitespace-nowrap">(1–5)</span>
                    </TableHead>
                    <TableHead scope="col" numeric className="whitespace-normal">
                      <span className="whitespace-nowrap">{secondHeading}</span>{" "}
                      <span className="whitespace-nowrap">(1–5)</span>
                    </TableHead>
                    <TableHead scope="col" numeric>
                      Fark
                    </TableHead>
                    <TableHead scope="col">Durum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.flatMap((row) =>
                    row.cells.map((cell, index) => (
                      <TableRow key={`${row.competencyId}-${cell.relation}`}>
                        {selected ? (
                          <TableHead scope="row">{row.competencyName}</TableHead>
                        ) : index === 0 ? (
                          <TableHead
                            scope="rowgroup"
                            rowSpan={row.cells.length}
                            // Top aligned, with the padding of a cell, so the name sits on the first row's line.
                            className="h-auto py-3.5 align-top"
                          >
                            {row.competencyName}
                          </TableHead>
                        ) : null}
                        {!selected && (
                          // Under the rowSpan cell this is the row's first cell but not the first column.
                          <TableCell className="max-sm:first:static">
                            {RELATION_LABELS[cell.relation]}
                          </TableCell>
                        )}
                        <TableCell numeric>{formatOptionalScore(cell.first)}</TableCell>
                        <TableCell numeric>{formatOptionalScore(cell.second)}</TableCell>
                        <TableCell numeric>
                          {cell.difference === null ? (
                            "—"
                          ) : (
                            <SignedDifference difference={cell.difference} />
                          )}
                        </TableCell>
                        <TableCell>
                          <ChangeBadge cell={cell} withReason />
                        </TableCell>
                      </TableRow>
                    )),
                  )}
                </TableBody>
              </Table>
            </div>
            <ul className="flex flex-col gap-3 sm:hidden">
              {rows.map((row) => (
                <li
                  key={row.competencyId}
                  className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-default)] p-4"
                >
                  <h3 className="text-base">{row.competencyName}</h3>
                  <ul className="flex flex-col divide-y divide-[var(--border-default)]">
                    {row.cells.map((cell) => (
                      <li key={cell.relation} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-semibold">{RELATION_LABELS[cell.relation]}</span>
                          <span className="tabular-nums">
                            {formatOptionalScore(cell.first)} → {formatOptionalScore(cell.second)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <ChangeBadge cell={cell} withReason />
                          {cell.difference !== null && (
                            <SignedDifference difference={cell.difference} />
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Relation chips over the competency table: the chosen relation and the page's other choices. */
type RelationFilter = { selected: Relation | null; keep: readonly HiddenParam[] };

function isShown(cell: MyComparisonCell): boolean {
  return (
    cell.first !== null ||
    cell.second !== null ||
    cell.reason === COMPARISON_REASONS.insufficientResponses
  );
}

function formatOptionalScore(score: number | null): string {
  return score === null ? "—" : formatScore(score);
}

/** "+0,4" with an up arrow, "−0,3" with a down arrow; colour only supports the sign. */
function SignedDifference({ difference }: { difference: number }) {
  const direction = changeDirection(difference);
  const text = formatDifference(difference);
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
  return <span className="font-semibold tabular-nums">{text}</span>;
}

/**
 * Artış (success) · Azalış (error) · Değişmedi (neutral), the same rule in the
 * cards, the type chart and the table (AC4, Kararlar 5). With no difference:
 * "Karşılaştırılamaz" and, if asked, the reason next to it (AC5).
 */
function ChangeBadge({
  cell,
  withReason = false,
}: {
  cell: Pick<MyComparisonCell, "difference" | "reason">;
  withReason?: boolean;
}) {
  if (cell.difference === null) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        {/* Muted gray, like "Kapandı", so it is not read as "Değişmedi" (neutral). */}
        <Badge variant="neutral" className={PERIOD_STATUS_META.closed.className}>
          {COMPARISON_MESSAGES.notComparable}
        </Badge>
        {withReason && cell.reason && (
          <span className="text-sm text-[var(--text-secondary)]">{cell.reason}</span>
        )}
      </span>
    );
  }
  const direction = changeDirection(cell.difference);
  const variant = direction === "increase" ? "success" : direction === "decrease" ? "error" : "neutral";
  return <Badge variant={variant}>{CHANGE_LABELS[direction]}</Badge>;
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
