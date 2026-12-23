"use client";

// "Yetkinlik puanlarım": competencies × sprints, each competency opens to who gave which score.
import { ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTip } from "@/components/ui-kit/info-tip";
import { cn } from "@/lib/utils";

import { formatScore, RELATIONS } from "./calculate-results";
import { HEAT_BANDS, heatBand, heatBandStyle } from "./heat-band";
import { journeyCompetencies, type JourneyPeriod, overallChange, scoreChange } from "./my-journey";
import { compactPeriodLabels } from "./period-axis-labels";
import { mostImprovedSentence } from "./my-result-sentences";
import { ChangeChip, Insight, RELATION_SHORT_LABELS, SelfGapBadge } from "./result-pieces";

export function MyCompetencyHeatTable({
  periods,
  commentLinks,
  note,
  children,
}: {
  /** Oldest first. */
  periods: readonly JourneyPeriod[];
  /** Competencies with comments in the newest period. */
  commentLinks: readonly { competencyId: string; count: number; href: string }[];
  /** Added to the (i) tip, e.g. how the overall average is weighted. */
  note?: string;
  children?: React.ReactNode;
}) {
  const competencies = journeyCompetencies(periods);
  const [open, setOpen] = useState<readonly string[]>(() => competencies.slice(0, 1).map((item) => item.id));
  const allOpen = open.length === competencies.length;
  // Efe (23 Ara): one short line per sprint in the header ("S1 ara"); the full name is the tooltip.
  const labels = compactPeriodLabels(periods.map((period) => period.title));
  const withChange = periods.length > 1;
  const rows = competencies.map((item) => {
    const cells = periods.map((period) => period.competencies.find((candidate) => candidate.id === item.id) ?? null);
    return { ...item, cells, difference: overallChange(cells[0], cells.at(-1)) };
  });

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        {/* The how-to-read and the weights are in the (i) tip, not lines under the title. */}
        <CardTitle as="h2" className="inline-flex items-center gap-1.5">
          Yetkinlik puanlarım
          <InfoTip
            text={`Sütunlar sprint, hücrede genel ortalama (1–5). Yetkinliğe basınca kimin nasıl puanladığı açılır.${note ? ` ${note}` : ""}`}
          />
        </CardTitle>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(allOpen ? [] : competencies.map((item) => item.id))}
        >
          {allOpen ? "Tümünü kapat" : "Tümünü aç"}
        </Button>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4">
        <ul aria-label="Renklerin puan aralığı" className="flex max-w-xl flex-wrap gap-1 text-xs font-semibold tabular-nums">
          {HEAT_BANDS.map((band, index) => (
            <li
              key={band.from}
              className="min-w-16 flex-1 rounded-[var(--radius-button)] px-1 py-1.5 text-center"
              style={heatBandStyle(index + 1)}
            >
              {band.label}
            </li>
          ))}
        </ul>
        {/* relative: the badges' absolutely placed screen-reader text stays inside the scroller (390px overflow). */}
        <div className="relative overflow-x-auto">
          <table className="w-full border-separate border-spacing-1 tabular-nums" style={{ minWidth: 210 + periods.length * 84 }}>
            <caption className="sr-only">Sprintlere göre yetkinlik puanların</caption>
            <thead>
              <tr className="text-sm text-[var(--text-secondary)]">
                <th scope="col" className="w-52 text-left font-semibold">
                  Yetkinlik
                </th>
                {periods.map((period, index) => (
                  <th key={period.id} scope="col" title={period.title} className="px-1 pb-1 text-center font-semibold">
                    {labels[index]}
                  </th>
                ))}
                {withChange && (
                  <th scope="col" className="w-20 text-center font-semibold">
                    Değişim
                  </th>
                )}
              </tr>
            </thead>
            {rows.map((row) => {
              const isOpen = open.includes(row.id);
              const comments = commentLinks.find((link) => link.competencyId === row.id);
              return (
                <tbody key={row.id}>
                  <tr>
                    <th scope="row" className="text-left font-semibold">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? open.filter((id) => id !== row.id) : [...open, row.id])}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-1.5 rounded-[var(--radius-button)] text-left hover:bg-[var(--bg-row-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
                      >
                        <ChevronRight aria-hidden="true" className={cn("size-4 shrink-0 transition-transform", isOpen && "rotate-90")} />
                        {row.name}
                      </button>
                    </th>
                    {row.cells.map((cell, index) => (
                      <ScoreCell key={periods[index].id} score={cell?.overall ?? null} strong />
                    ))}
                    {withChange && (
                      <td className="text-center">
                        <ChangeChip difference={row.difference} />
                      </td>
                    )}
                  </tr>
                  {isOpen &&
                    RELATIONS.map((relation) => (
                      <tr key={relation}>
                        <th scope="row" className="pl-6 text-left text-sm font-normal text-[var(--text-secondary)]">
                          {RELATION_SHORT_LABELS[relation]}
                        </th>
                        {row.cells.map((cell, index) => (
                          <ScoreCell key={periods[index].id} score={cell?.scores[relation] ?? null} />
                        ))}
                        {withChange && (
                          <td className="text-center">
                            <ChangeChip difference={scoreChange(row.cells[0]?.scores[relation], row.cells.at(-1)?.scores[relation])} />
                          </td>
                        )}
                      </tr>
                    ))}
                  {isOpen && (comments || row.cells.at(-1)?.selfGapLabel) && (
                    <tr>
                      <td colSpan={periods.length + (withChange ? 2 : 1)} className="py-1.5 pl-6 text-sm">
                        <span className="flex flex-wrap items-center gap-3">
                          <SelfGapBadge label={row.cells.at(-1)?.selfGapLabel ?? null} />
                          {comments && (
                            <Link
                              href={comments.href}
                              // Efe (23 Ara): a link that changes the page is a button (outline, ArrowRight).
                              className={buttonVariants({ variant: "outline", size: "sm" })}
                            >
                              {labels.at(-1)}: {comments.count} yorumu gör <ArrowRight aria-hidden="true" />
                            </Link>
                          )}
                        </span>
                      </td>
                    </tr>
                  )}
                </tbody>
              );
            })}
          </table>
        </div>
        {withChange && <Insight>{mostImprovedSentence(rows, "yetkinliğinde")}</Insight>}
        {children}
      </CardContent>
    </Card>
  );
}

function ScoreCell({ score, strong = false }: { score: number | null; strong?: boolean }) {
  return (
    <td
      className={cn("h-11 rounded-[var(--radius-button)] px-2 text-center", strong && "font-semibold")}
      style={score === null ? undefined : heatBandStyle(heatBand(score))}
    >
      {score === null ? <span className="text-[var(--text-secondary)]">—</span> : formatScore(score)}
    </td>
  );
}
