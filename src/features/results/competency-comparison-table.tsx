"use client";

// Competency comparison of "/sonuclarim/karsilastir". Efe (23 Ara, "çok karışık, tablo çirkin"): one toolbar row
// (İlişki and Sıra as inline menus, the two periods' short names with their colour dots), then one row per
// competency (× relation under "Tümü") with a dumbbell on one shared, zoomed axis and the ↑/↓ change on the
// right (relations are named in words; no type dots, they clashed with the period colours). The plain table opens with "Tablo olarak göster". No description line. Choosing a relation filters the
// rows already on the page: no reload; the address keeps ?iliski= so a refresh shows the same. The data is the
// already masked comparison from the server (nothing new is computed here).
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { FilterSelect } from "@/components/ui-kit/filter-select";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SideLegend } from "@/features/growth-comparison/parts";
import { ScoreAxis, ScoreDumbbell } from "@/features/growth-comparison/score-rail";
import { scoreScale, SIDE_COLORS } from "@/features/growth-comparison/side-style";

import { formatScore, RELATIONS, type Relation } from "./calculate-results";
import type { MyComparisonCell, MyPeriodComparison } from "./compare-my-periods";
import {
  ChangeBadge,
  COMPARISON_MESSAGES,
  formatOptionalScore,
  isShown,
  RELATION_PARAM,
  type RelationFilter,
  SignedDifference,
} from "./comparison-cells";
import { countCommonCompetencies } from "./comparison-overview";
import { NO_PROGRAM_TEAM_MESSAGE } from "./competency-map";
import { RELATION_LABELS } from "./load-results";
import { compactPeriodLabels } from "./period-axis-labels";

const ALL = "tum";
type Order = "varsayilan" | "artan";
const ORDER_LABELS: Record<Order, string> = { varsayilan: "Varsayılan", artan: "En çok artan üstte" };

/**
 * Competency × relation scores of both periods with the difference (AC2–AC5). Relations with no score or hidden
 * score on both sides are left out; a row with a score on one side only says "Karşılaştırılamaz" with the reason.
 */
export function CompetencyComparisonTable({
  comparison,
  relationFilter,
}: {
  comparison: MyPeriodComparison;
  relationFilter?: RelationFilter;
}) {
  // The server's choice first; the menu changes it here without a new page.
  const [chosen, setChosen] = useState<Relation | null>(relationFilter?.selected ?? null);
  const [order, setOrder] = useState<Order>("varsayilan");
  const [asTable, setAsTable] = useState(false);
  const shownRows = comparison.rows
    .map((row) => ({ ...row, cells: row.cells.filter(isShown) }))
    .filter((row) => row.cells.length > 0);
  // Relations that have a row at all, in RELATIONS order, for the menu.
  const relations = RELATIONS.filter((relation) =>
    shownRows.some((row) => row.cells.some((cell) => cell.relation === relation)),
  );
  const selected = chosen && relations.includes(chosen) ? chosen : null;

  function choose(value: string) {
    const relation = (relations as readonly string[]).includes(value) ? (value as Relation) : null;
    setChosen(relation);
    const url = new URL(window.location.href);
    if (relation) url.searchParams.set(RELATION_PARAM, relation);
    else url.searchParams.delete(RELATION_PARAM);
    window.history.replaceState(window.history.state, "", url);
  }
  const filtered = shownRows
    .map((row) => ({
      ...row,
      cells: selected ? row.cells.filter((cell) => cell.relation === selected) : row.cells,
    }))
    .filter((row) => row.cells.length > 0);
  // "En çok artan üstte": by the row's largest difference; rows with no difference last.
  const best = (cells: readonly MyComparisonCell[]) =>
    Math.max(...cells.map((cell) => (cell.difference === null ? Number.NEGATIVE_INFINITY : cell.difference)));
  const rows = order === "artan" ? filtered.toSorted((a, b) => best(b.cells) - best(a.cells)) : filtered;
  const hasCommon = countCommonCompetencies(comparison) > 0;
  const [firstLabel, secondLabel] = compactPeriodLabels([comparison.first.title, comparison.second.title]) as [string, string];
  // One axis for every row, so the rows stay comparable.
  const scale = scoreScale(rows.flatMap((row) => row.cells.flatMap((cell) => [cell.first, cell.second])));

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Yetkinlik karşılaştırması</CardTitle>
        {rows.length > 0 ? (
          <CardAction>
            <Button variant="outline" size="sm" onClick={() => setAsTable((current) => !current)}>
              {asTable ? "Grafik olarak göster" : "Tablo olarak göster"}
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!hasCommon && <StatusMessage variant="info">{COMPARISON_MESSAGES.noCommonCompetency}</StatusMessage>}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {relationFilter && relations.length > 1 && (
            <FilterSelect
              label="İlişki"
              selectedValue={selected ?? ALL}
              onSelect={choose}
              options={[
                { value: ALL, label: "Tümü", href: "#" },
                ...relations.map((relation) => ({ value: relation, label: RELATION_LABELS[relation], href: "#" })),
              ]}
            />
          )}
          {rows.length > 1 && (
            <FilterSelect
              label="Sıra"
              selectedValue={order}
              onSelect={(value) => setOrder(value as Order)}
              options={(Object.keys(ORDER_LABELS) as Order[]).map((value) => ({ value, label: ORDER_LABELS[value], href: "#" }))}
            />
          )}
          <div className="sm:ml-auto">
            <SideLegend first={firstLabel} second={secondLabel} />
          </div>
        </div>
        {/* Efe rev28: when neither period has the program team's evaluation, say so (one small line). */}
        {relationFilter && !relations.includes("program_team") && (
          <p className="text-sm text-[var(--text-secondary)]">{NO_PROGRAM_TEAM_MESSAGE}</p>
        )}
        {rows.length > 0 &&
          (asTable ? (
            <div className="overflow-x-auto">
              <Table>
                <TableCaption className="sr-only">
                  {comparison.first.title} ile {comparison.second.title} dönemlerinin yetkinlik puanları
                  {selected ? ` (${RELATION_LABELS[selected]})` : ""}
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Yetkinlik</TableHead>
                    {!selected && <TableHead scope="col">İlişki</TableHead>}
                    {([["first", firstLabel, comparison.first.title], ["second", secondLabel, comparison.second.title]] as const).map(
                      ([side, label, title]) => (
                        <TableHead key={side} scope="col" numeric title={title}>
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: SIDE_COLORS[side] }} />
                            {label}
                          </span>
                        </TableHead>
                      ),
                    )}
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
                          <TableHead scope="rowgroup" rowSpan={row.cells.length} className="h-auto py-3.5 align-top">
                            {row.competencyName}
                          </TableHead>
                        ) : null}
                        {!selected && <TableCell className="max-sm:first:static">{RELATION_LABELS[cell.relation]}</TableCell>}
                        <TableCell numeric>{formatOptionalScore(cell.first)}</TableCell>
                        <TableCell numeric>{formatOptionalScore(cell.second)}</TableCell>
                        <TableCell numeric>
                          {cell.difference === null ? "—" : <SignedDifference difference={cell.difference} />}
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
          ) : (
            <div className="flex flex-col">
              <ul className="flex flex-col">
                {rows.map((row) => (
                  <li key={row.competencyId} data-competency-row="" className="border-t border-[var(--border-default)] py-2 first:border-t-0">
                    {selected ? null : <h3 className="pt-1 text-sm font-semibold">{row.competencyName}</h3>}
                    <ul className="flex flex-col">
                      {row.cells.map((cell) => (
                        <CellRow
                          key={cell.relation}
                          cell={cell}
                          name={selected ? row.competencyName : RELATION_LABELS[cell.relation]}
                          firstLabel={firstLabel}
                          secondLabel={secondLabel}
                          scale={scale}
                        />
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
              <div className="sm:grid sm:grid-cols-[9rem_minmax(0,1fr)_6.5rem] sm:gap-x-3">
                <div className="sm:col-start-2">
                  <ScoreAxis scale={scale} />
                </div>
              </div>
              {scale.zoomed ? (
                <p className="text-center text-xs text-[var(--text-secondary)]">Ölçek: {scale.label}</p>
              ) : null}
            </div>
          ))}
      </CardContent>
    </Card>
  );
}

function CellRow({
  cell,
  name,
  firstLabel,
  secondLabel,
  scale,
}: {
  cell: MyComparisonCell;
  name: string;
  firstLabel: string;
  secondLabel: string;
  scale: ReturnType<typeof scoreScale>;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 sm:grid-cols-[9rem_minmax(0,1fr)_6.5rem]">
      <span className="inline-flex min-w-0 items-center gap-2 text-sm">
        <span className="min-w-0 break-words">{name}</span>
        <span className="sr-only">
          {firstLabel}: {formatOptionalScore(cell.first)}, {secondLabel}: {formatOptionalScore(cell.second)}
        </span>
      </span>
      <div className="col-span-2 row-start-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        <ScoreDumbbell first={cell.first} second={cell.second} scale={scale} judged format={formatScore} />
      </div>
      <span className="justify-self-end text-right">
        {cell.difference === null ? (
          // The reason is the tooltip (and read out), so the column stays one line.
          <span className="text-sm text-[var(--text-secondary)]" title={cell.reason ?? undefined}>
            {COMPARISON_MESSAGES.notComparable}
            {cell.reason ? <span className="sr-only"> {cell.reason}</span> : null}
          </span>
        ) : cell.difference === 0 ? (
          <span className="text-sm text-[var(--text-secondary)]">— Değişmedi</span>
        ) : (
          <span className="text-sm font-semibold">
            <SignedDifference difference={cell.difference} />
          </span>
        )}
      </span>
    </li>
  );
}
