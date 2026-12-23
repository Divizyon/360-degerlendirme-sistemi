// Server Component for "/sonuclarim/karsilastir" (US 3.3.4, US 7.1.1). Pure presentation: every number
// comes from my-journey.ts and compare-my-periods.ts. The pickers and the swap button are links that keep
// the other choices.
import { ArrowDown, ArrowLeftRight, ArrowUp, ChevronDown } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { cn } from "@/lib/utils";

import { formatScore, RELATIONS } from "./calculate-results";
import { changeDirection, describeChange, type MyComparisonCell } from "./compare-my-periods";
import { COMPARISON_MESSAGES, COMPARISON_PATH, RELATION_PARAM, SignedDifference } from "./comparison-cells";
import { iterationOptions, orderPickerPeriods } from "./comparison-overview";
import { CompetencyComparisonTable } from "./competency-comparison-table";
import { CompetencyProfileCard } from "./competency-profile-card";
import { JourneyCard } from "./journey-cards";
import type { MyComparisonPageData } from "./my-comparison-data";
import { competencyChanges, type JourneyPeriod, scoreChange } from "./my-journey";
import { changeExtremesSentence, relationChangeSentence } from "./my-result-sentences";
import { Insight, Legend, LegendDot, NoResultsYet, PERIOD_COLORS, RelationBars, SinglePeriodNote } from "./result-pieces";

export const FIRST_PERIOD_PARAM = "ilk";
export const SECOND_PERIOD_PARAM = "ikinci";
// Shared with the client competency table (comparison-cells.tsx); re-exported for the page and tests.
export { COMPARISON_MESSAGES, COMPARISON_PATH, RELATION_PARAM };

export function MyComparisonView({ data }: { data: MyComparisonPageData }) {
  const { comparison, journey } = data;
  return (
    <section className="flex w-full flex-col gap-5" aria-labelledby="comparison-heading">
      <PageHeader
        titleId="comparison-heading"
        title="Karşılaştırma"
        description="İki dönemini seç, nerede ilerlediğini gör."
      />
      {journey.length === 0 ? (
        <NoResultsYet title="Karşılaştıracak sonucun henüz yok" />
      ) : journey.length === 1 ? (
        <SinglePeriodNote
          title="Karşılaştırma ikinci sprintle açılır"
          description="İkinci sprintin yayımlanınca ikisini yan yana göreceksin. Şimdilik ilk sprintinde kim nasıl değerlendirdi, ona bak."
          period={journey[0]}
        />
      ) : (
        <>
          <Pickers data={data} />
          {comparison ? (
            <Comparison data={data} comparison={comparison} />
          ) : (
            <StatusMessage variant="info">{COMPARISON_MESSAGES.samePeriod}</StatusMessage>
          )}
        </>
      )}
    </section>
  );
}

function comparisonHref(firstId: string | null, secondId: string | null, relation: string | null): string {
  const query = new URLSearchParams();
  if (firstId) query.set(FIRST_PERIOD_PARAM, firstId);
  if (secondId) query.set(SECOND_PERIOD_PARAM, secondId);
  if (relation) query.set(RELATION_PARAM, relation);
  return `${COMPARISON_PATH}?${query}`;
}

function Pickers({ data }: { data: MyComparisonPageData }) {
  return (
    <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <PeriodSide data={data} side="first" title="Birinci" />
      <Link
        href={comparisonHref(data.secondId, data.firstId, data.relation)}
        scroll={false}
        aria-label="Tarafları değiştir"
        title="Tarafları değiştir"
        className={cn(buttonVariants({ variant: "ghost" }), "justify-self-center")}
      >
        <ArrowLeftRight aria-hidden="true" className="max-lg:rotate-90" />
      </Link>
      <PeriodSide data={data} side="second" title="İkinci" />
    </div>
  );
}

function PeriodSide({ data, side, title }: { data: MyComparisonPageData; side: "first" | "second"; title: string }) {
  const [selectedId, otherId] = side === "first" ? [data.firstId, data.secondId] : [data.secondId, data.firstId];
  const hrefOf = (id: string) =>
    side === "first" ? comparisonHref(id, otherId, data.relation) : comparisonHref(otherId, id, data.relation);
  const iterations = iterationOptions(data.periods, data.iterations, selectedId, otherId);
  const chosen = iterations.find((option) => option.selected);
  // With a "Dönem" choice the sprint list holds only that iteration's sprints.
  const sprints = chosen ? data.periods.filter((period) => data.iterations.get(period.id)?.id === chosen.id) : data.periods;
  return (
    <div
      role="group"
      aria-label={title}
      className="flex min-w-0 flex-col gap-3 rounded-[var(--radius-card)] border border-l-4 border-[var(--border-card)] bg-[var(--bg-surface)] p-5"
      style={{ borderLeftColor: PERIOD_COLORS[side] }}
    >
      <p className="flex items-center gap-2 text-sm">
        <LegendDot color={PERIOD_COLORS[side]} />
        {title}
      </p>
      <div className="flex flex-wrap gap-4">
        {chosen && (
          <PeriodSelect
            label="Dönem"
            selectedId={chosen.id}
            options={iterations.map((option) => ({
              id: option.id,
              label: option.name,
              href: option.periodId ? hrefOf(option.periodId) : "#",
              disabled: option.periodId === null,
              description: option.periodId === null ? "Diğer tarafta seçili" : null,
            }))}
          />
        )}
        <PeriodSelect
          label="Sprint"
          selectedId={selectedId}
          options={orderPickerPeriods(sprints, otherId, side).map(({ period, taken }) => ({
            id: period.id,
            label: period.title,
            description: taken ? "Diğer tarafta seçili" : null,
            href: hrefOf(period.id),
            // The same period cannot be on both sides.
            disabled: taken,
          }))}
        />
      </div>
    </div>
  );
}

function Comparison({
  data,
  comparison: { first, second, details },
}: {
  data: MyComparisonPageData;
  comparison: NonNullable<MyComparisonPageData["comparison"]>;
}) {
  const order = data.journey.map((period) => period.id);
  const forward = order.indexOf(first.id) < order.indexOf(second.id);
  return (
    <>
      <DifferenceStrip first={first} second={second} />
      <div className={cn("grid gap-5", data.journey.length <= MAX_SIDE_BY_SIDE_PERIODS && "xl:grid-cols-2")}>
        <Card className="min-w-0">
          <CardHeader className="flex flex-col gap-2">
            <CardTitle as="h2">Kim nasıl değerlendirdi?</CardTitle>
            <Legend
              items={[
                { label: first.title, color: PERIOD_COLORS.first },
                { label: second.title, color: PERIOD_COLORS.second },
              ]}
            />
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <RelationBars
              sides={[
                { ...first, color: PERIOD_COLORS.first },
                { ...second, color: PERIOD_COLORS.second },
              ]}
            />
            <Insight>
              {relationChangeSentence(
                RELATIONS.map((relation) => ({
                  relation,
                  difference: scoreChange(first.scores[relation], second.scores[relation]),
                })),
              )}
            </Insight>
          </CardContent>
        </Card>
        <JourneyCard
          periods={data.journey}
          marks={{ [first.id]: PERIOD_COLORS.first, [second.id]: PERIOD_COLORS.second }}
          description="Büyük noktalar seçtiğin iki dönem · puan 0–5"
        />
      </div>
      <CompetencyProfileCard first={first} second={second} forward={forward} />
      <details className="group" open={data.relation !== null}>
        <summary
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "w-fit cursor-pointer list-none gap-2 [&::-webkit-details-marker]:hidden",
          )}
        >
          Bütün puanları tablo olarak gör
          <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-4">
          <CompetencyComparisonTable
            comparison={details}
            relationFilter={{
              selected: data.relation,
              keep: [
                { name: FIRST_PERIOD_PARAM, value: data.firstId },
                { name: SECOND_PERIOD_PARAM, value: data.secondId },
              ],
            }}
          />
        </div>
      </details>
    </>
  );
}

const MAX_SCORE = 5;
/** With more periods the journey chart needs the full width, or a chosen period is scrolled out of view. */
const MAX_SIDE_BY_SIDE_PERIODS = 5;

/** Both overall scores, their difference and where they are on the 0–5 line. */
function DifferenceStrip({ first, second }: { first: JourneyPeriod; second: JourneyPeriod }) {
  const difference = scoreChange(first.overall, second.overall);
  const extremes = changeExtremesSentence(competencyChanges(first, second));
  return (
    <Card>
      <CardContent className="grid grid-cols-2 items-center gap-x-6 gap-y-4 md:grid-cols-[auto_minmax(0,1fr)_auto]">
        <StripScore period={first} />
        <div className="col-span-2 row-start-2 flex flex-col items-center gap-3 md:col-span-1 md:col-start-2 md:row-start-1">
          <p className="text-h2">
            {difference === null ? (
              <span className="text-base text-[var(--text-secondary)]">
                Fark hesaplanmadı: dönemlerden birinin genel puanı yok.
              </span>
            ) : (
              <SignedDifference difference={difference} />
            )}
          </p>
          <div aria-hidden="true" className="relative h-2 w-full rounded-[var(--radius-button)] bg-[var(--bg-muted)]">
            {([["first", first.overall], ["second", second.overall]] as const).map(([side, score]) =>
              score === null ? null : (
                <span
                  key={side}
                  // The second dot is smaller, so equal scores show both.
                  className={cn(
                    "absolute top-1/2 -translate-1/2 rounded-full border-2 border-[var(--bg-surface)]",
                    side === "first" ? "size-6" : "size-4",
                  )}
                  style={{ left: `${(score / MAX_SCORE) * 100}%`, background: PERIOD_COLORS[side] }}
                />
              ),
            )}
          </div>
          {extremes && <p className="text-center text-sm">{extremes}</p>}
        </div>
        <StripScore period={second} className="text-right" />
      </CardContent>
    </Card>
  );
}

function StripScore({ period, className }: { period: JourneyPeriod; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <span className="text-sm text-[var(--text-secondary)]">{period.title}</span>
      <span className="font-heading text-display font-semibold tabular-nums">
        {period.overall === null ? "—" : formatScore(period.overall)}
      </span>
    </div>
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
