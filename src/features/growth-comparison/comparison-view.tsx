// The comparison page: picker, headline difference, competencies, radar, people or journey, evaluator types.
import { ArrowLeftRight, ChartLine } from "lucide-react";
import Link from "next/link";
import { BackLink } from "@/components/ui-kit/back-link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui-kit/page-header";
import { Radar } from "@/components/ui-kit/radar";
import { formatScoreValue } from "@/features/results/comparison-shared";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";
import { cn } from "@/lib/utils";

import { blockedMessage } from "./blocked";
import { type ComparedRaterType, type GrowthComparison, type SideSummary, type TypeComparison } from "./comparison";
import { ComparisonPicker } from "./comparison-picker";
import { CompetencyCard } from "./competency-card";
import { JourneyCard } from "./journey-card";
import type { GrowthOptions } from "./load-growth-comparison";
import { Delta, SectionNote, SideDot, SideLegend, sideValueText } from "./parts";
import { PeopleCard } from "./people-card";
import { personHrefs } from "./person-links";
import { GROWTH_PATH, type ComparisonKind } from "./selection";
import { BOTH_SIDES, changeLineColor, formatScaleTick, pairLefts, scorePercent, scoreScale, SIDE_COLORS } from "./side-style";
import { describeComparison } from "./summary";

const KIND_LABELS: Record<ComparisonKind, string> = {
  donem: "Dönemler",
  sprint: "Sprintler",
  katilimci: "Katılımcılar",
};
const TYPE_LABELS: Record<ComparedRaterType, string> = {
  self: "Öz değerlendirme",
  teammate: "Akran",
  mentor: "Mentor",
  program_team: "Program ekibi",
};
/** A radar needs at least three axes to have a shape. */
const MIN_RADAR_AXES = 3;

/** Short names for legends: only what tells the two sides apart. */
function sideLabels({ first, second }: GrowthComparison): [string, string] {
  if (first.title !== second.title) {
    return [first.title, second.title];
  }
  return first.detail !== second.detail ? [first.detail, second.detail] : ["Birinci", "İkinci"];
}

function KindTabs({ kind }: { kind: ComparisonKind }) {
  return (
    <nav aria-label="Karşılaştırma türü" className={SEGMENTED_RAIL_CLASS}>
      {(Object.keys(KIND_LABELS) as ComparisonKind[]).map((id) => (
        <Link
          key={id}
          href={`${GROWTH_PATH}?tur=${id}`}
          aria-current={id === kind ? "page" : undefined}
          className={segmentedButtonClass(id === kind)}
        >
          {KIND_LABELS[id]}
        </Link>
      ))}
    </nav>
  );
}

function SideScore({ side, summary }: { side: "first" | "second"; summary: SideSummary }) {
  return (
    <div className={cn("min-w-0", side === "second" && "text-right")}>
      <div className={cn("mb-2 flex items-start gap-2", side === "second" && "flex-row-reverse")}>
        <SideDot side={side} className="mt-1.5" />
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-[var(--text-primary)]">{summary.title}</p>
          <p className="text-[var(--text-secondary)]">
            {summary.detail}
            {summary.participantCount === null ? "" : ` · ${summary.participantCount} katılımcı`}
          </p>
        </div>
      </div>
      <p className="font-heading text-[3rem] leading-none font-semibold">{formatScoreValue(summary.score)}</p>
    </div>
  );
}

function ScoreRail({ first, second, judged }: { first: number | null; second: number | null; judged: boolean }) {
  const scores = [first, second].filter((score) => score !== null);
  const [low, high] = [Math.min(...scores), Math.max(...scores)];
  // Efe (23 Ara): the axis zooms in to the two scores (scoreScale); close dots stay >= 24px apart.
  const scale = scoreScale(scores);
  const lefts = pairLefts(scale, low, high);
  const sameScore = scores.length === 2 && low === high;
  const leftOf = (score: number) =>
    scores.length < 2 || sameScore ? `${scale.percent(score)}%` : score === low ? lefts.low : lefts.high;
  return (
    <div aria-hidden="true" className="mx-2.5">
      <div className="relative h-2 rounded-[var(--radius-card)] bg-[var(--bg-muted)]">
        {scores.length === 2 && !sameScore ? (
          <span
            data-slot="change-line"
            className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full"
            style={{ left: lefts.low, right: `calc(100% - ${lefts.high})`, background: changeLineColor(first, second, judged) }}
          />
        ) : null}
        {(["first", "second"] as const).map((side) => {
          const score = side === "first" ? first : second;
          return score === null ? null : (
            <span
              key={side}
              className="absolute top-1/2 size-5 -translate-1/2 rounded-full border-2 border-[var(--bg-surface)]"
              style={{ left: leftOf(score), background: sameScore ? BOTH_SIDES : SIDE_COLORS[side] }}
            />
          );
        })}
      </div>
      <div className="relative mt-3 h-5 text-[13px] text-[var(--text-secondary)] tabular-nums">
        {scale.ticks.map((tick) => (
          <span key={tick} className="absolute -translate-x-1/2" style={{ left: `${scale.percent(tick)}%` }}>
            {formatScaleTick(tick)}
          </span>
        ))}
      </div>
      {scale.zoomed ? <p className="mt-1 text-center text-xs text-[var(--text-secondary)]">Ölçek: {scale.label}</p> : null}
    </div>
  );
}

function Headline({ comparison }: { comparison: GrowthComparison }) {
  const { first, second, delta, sameSubject } = comparison;
  return (
    <Card>
      <CardContent>
        <h2 className="sr-only">Genel puan farkı</h2>
        <div className="grid grid-cols-2 items-center gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,15rem)]">
          <SideScore side="first" summary={first} />
          <div className="order-last col-span-2 space-y-2 text-center lg:order-none lg:col-span-1">
            <p className="flex items-center justify-center gap-2 font-heading text-h2 font-semibold">
              {sameSubject ? <span className="sr-only">Değişim</span> : <span>Fark</span>}
              <Delta value={delta} judged={sameSubject} className="text-[length:inherit]" />
            </p>
            <ScoreRail first={first.score} second={second.score} judged={sameSubject} />
            <p className="text-[15px]">{describeComparison(comparison)}</p>
          </div>
          <SideScore side="second" summary={second} />
        </div>
      </CardContent>
    </Card>
  );
}

function RadarCard({ comparison, labels }: { comparison: GrowthComparison; labels: [string, string] }) {
  const rows = comparison.competencies
    .filter((row) => row.delta !== null)
    // A fixed order keeps the shape comparable between two choices; the card next to it sorts by change.
    .toSorted((a, b) => a.name.localeCompare(b.name, "tr"));
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Yetkinlik profili</CardTitle>
        <CardDescription>Şekil büyüdükçe puan yükselir</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.length < MIN_RADAR_AXES ? (
          <SectionNote>Profil için iki tarafta da puanı olan en az {MIN_RADAR_AXES} yetkinlik gerekir.</SectionNote>
        ) : (
          <>
            <SideLegend first={labels[0]} second={labels[1]} />
            <Radar
              label={`Yetkinlik profili: ${labels[0]} ve ${labels[1]}`}
              axes={rows.map((row) => row.name)}
              series={[
                { name: labels[0], color: SIDE_COLORS.first, values: rows.map((row) => row.first.score) },
                { name: labels[1], color: SIDE_COLORS.second, values: rows.map((row) => row.second.score) },
              ]}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function TypesCard({ types, labels }: { types: readonly TypeComparison[]; labels: [string, string] }) {
  const scored = types.filter((row) => row.first.score !== null || row.second.score !== null);
  if (scored.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Kim nasıl değerlendirdi?</CardTitle>
        <CardDescription>Değerlendiren türüne göre ortalama</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <SideLegend first={labels[0]} second={labels[1]} />
        <ul className="space-y-3.5">
          {scored.map((row) => (
            <li key={row.type}>
              <h3 className="mb-1 text-sm font-semibold">{TYPE_LABELS[row.type]}</h3>
              {(["first", "second"] as const).map((side, index) => {
                const value = row[side];
                return (
                  <div key={side} className="mt-[3px] flex items-center gap-3">
                    <span className="sr-only">{labels[index]}:</span>
                    <span aria-hidden="true" className="h-3 flex-1 bg-[var(--bg-muted)]">
                      {value.score === null ? null : (
                        <span
                          className="block h-full rounded-r-[var(--radius-card)]"
                          style={{ width: `${scorePercent(value.score)}%`, background: SIDE_COLORS[side] }}
                        />
                      )}
                    </span>
                    <span
                      className={cn(
                        "text-right text-sm leading-none tabular-nums",
                        value.score === null ? "text-[13px] text-[var(--text-secondary)]" : "w-9 font-semibold",
                      )}
                    >
                      {sideValueText(value)}
                    </span>
                  </div>
                );
              })}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

type GrowthComparisonViewProps = { kind: ComparisonKind; options: GrowthOptions; comparison: GrowthComparison | null };

export function GrowthComparisonView({ kind, options, comparison }: GrowthComparisonViewProps) {
  const labels = comparison ? sideLabels(comparison) : null;
  const { first, second } = comparison?.selection ?? {};
  const blocked = comparison ? blockedMessage(comparison, options) : null;
  return (
    <section className="space-y-5" aria-labelledby="growth-heading">
      <BackLink href={GROWTH_PATH}>Karşılaştırma ana sayfası</BackLink>
      <PageHeader title="Gelişim karşılaştırması" titleId="growth-heading" actions={<KindTabs kind={kind} />} />

      {!comparison || !labels ? (
        <EmptyState
          icon={<ChartLine />}
          title="Henüz karşılaştırılacak sonuç yok"
          description="Bir sprintin sonuçları yayımlanınca karşılaştırma burada açılır."
          action={
            <Link href="/donemler" className={buttonVariants()}>
              Dönemlere git
            </Link>
          }
        />
      ) : blocked ? (
        <>
          <ComparisonPicker selection={comparison.selection} options={options} />
          <EmptyState
            icon={<ArrowLeftRight />}
            title={blocked.title}
            description={blocked.description}
            action={
              blocked.action ? (
                <Link href={blocked.action.href} className={buttonVariants()}>
                  {blocked.action.label}
                </Link>
              ) : undefined
            }
          />
        </>
      ) : (
        <>
          <ComparisonPicker selection={comparison.selection} options={options} />
          <Headline comparison={comparison} />
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
            <CompetencyCard
              rows={comparison.competencies}
              firstLabel={labels[0]}
              secondLabel={labels[1]}
              judged={comparison.sameSubject}
            />
            <RadarCard comparison={comparison} labels={labels} />
            {comparison.people ? (
              <PeopleCard
                people={comparison.people}
                firstLabel={labels[0]}
                secondLabel={labels[1]}
                hrefs={personHrefs(comparison, options)}
              />
            ) : null}
            {comparison.journey && first?.kind === "katilimci" && second?.kind === "katilimci" ? (
              <JourneyCard
                journey={comparison.journey}
                competencies={comparison.competencies
                  .map(({ id, name }) => ({ id, name }))
                  .toSorted((a, b) => a.name.localeCompare(b.name, "tr"))}
                firstSprintId={first.sprintId}
                secondSprintId={second.sprintId}
              />
            ) : null}
            <TypesCard types={comparison.types} labels={labels} />
          </div>
        </>
      )}
    </section>
  );
}
