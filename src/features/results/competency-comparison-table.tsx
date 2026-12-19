"use client";

// Competency table of "/sonuclarim/karsilastir" with the relation chips (Efe
// rev29). Choosing a relation filters the rows already on the page: no reload,
// no jump to the top; the address keeps ?iliski= so a refresh shows the same.
// The data is the already masked comparison from the server (nothing new is
// computed here). Without JavaScript the chips are a plain GET form.
import { useState } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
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

import { RELATIONS, type Relation } from "./calculate-results";
import type { MyPeriodComparison } from "./compare-my-periods";
import {
  ChangeBadge,
  COMPARISON_MESSAGES,
  formatOptionalScore,
  COMPARISON_PATH,
  HiddenParams,
  isShown,
  RELATION_PARAM,
  type RelationFilter,
  SignedDifference,
} from "./comparison-cells";
import { countCommonCompetencies } from "./comparison-overview";
import { NO_PROGRAM_TEAM_MESSAGE } from "./competency-map";
import { RELATION_LABELS } from "./load-results";

/**
 * Competency × relation scores of both periods with the difference and the
 * change in words (AC2–AC5). Relations with no score or hidden score on both
 * sides are left out; a row with a score on one side only is "Karşılaştırılamaz"
 * with the reason.
 */
export function CompetencyComparisonTable({
  comparison,
  relationFilter,
}: {
  comparison: MyPeriodComparison;
  relationFilter?: RelationFilter;
}) {
  // The server's choice first; a chip click changes it here without a new page.
  const [chosen, setChosen] = useState<Relation | null>(relationFilter?.selected ?? null);
  const shownRows = comparison.rows
    .map((row) => ({ ...row, cells: row.cells.filter(isShown) }))
    .filter((row) => row.cells.length > 0);
  // Relations that have a row at all, in RELATIONS order, for the chips.
  const relations = RELATIONS.filter((relation) =>
    shownRows.some((row) => row.cells.some((cell) => cell.relation === relation)),
  );
  const selected =
    chosen && relations.includes(chosen) ? chosen : null;

  function choose(event: React.MouseEvent<HTMLButtonElement>, relation: Relation | null) {
    // With JavaScript: filter in place and keep the address in step, no reload or scroll.
    // Without it the chip submits the GET form as before.
    event.preventDefault();
    setChosen(relation);
    const url = new URL(window.location.href);
    if (relation) url.searchParams.set(RELATION_PARAM, relation);
    else url.searchParams.delete(RELATION_PARAM);
    window.history.replaceState(window.history.state, "", url);
  }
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
                <Chip
                  type="submit"
                  name={RELATION_PARAM}
                  value=""
                  selected={selected === null}
                  onClick={(event) => choose(event, null)}
                >
                  Tümü
                </Chip>
                {relations.map((relation) => (
                  <Chip
                    key={relation}
                    type="submit"
                    name={RELATION_PARAM}
                    value={relation}
                    selected={selected === relation}
                    onClick={(event) => choose(event, relation)}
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
