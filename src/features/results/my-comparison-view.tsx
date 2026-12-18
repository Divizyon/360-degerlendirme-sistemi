// Server Component for "/sonuclarim/karsilastir" (US 3.3.4). Pure presentation:
// the comparison and masking are done on the server (compare-my-periods.ts,
// load-my-results.ts). The selection form is a plain GET form, so it works
// without JavaScript.
import { ArrowDown, ArrowUp, GitCompareArrows } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldLabel } from "@/components/ui/field";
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
import { selectClassName } from "@/features/period/form-styles";

import { formatScore } from "./calculate-results";
import {
  changeDirection,
  describeChange,
  type MyComparisonCell,
  type MyOverallComparison,
  type MyPeriodComparison,
} from "./compare-my-periods";
import { EVALUATION_TYPE_LABELS, RELATION_LABELS } from "./load-results";
import type { MyComparisonPageData } from "./my-comparison-data";
import { MyProgressChart, type ProgressChartRow } from "./my-progress-chart";

export const COMPARISON_PATH = "/sonuclarim/karsilastir";
export const FIRST_PERIOD_PARAM = "ilk";
export const SECOND_PERIOD_PARAM = "ikinci";

export const COMPARISON_MESSAGES = {
  notEnoughPeriods: "Karşılaştırma için en az iki yayımlanmış dönem gerekir.",
  samePeriod: "Karşılaştırmak için iki farklı dönem seçin.",
} as const;

export function MyComparisonView({ data }: { data: MyComparisonPageData }) {
  return (
    <section className="flex w-full flex-col gap-6" aria-labelledby="comparison-heading">
      <div className="flex flex-col gap-3">
        <div>
          <Link
            href="/sonuclarim"
            className="inline-flex items-center text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            ← Sonuçlarıma dön
          </Link>
        </div>
        <h1 id="comparison-heading">
          Dönemleri karşılaştır
        </h1>
      </div>

      {data.notEnoughPeriods ? (
        <EmptyState
          icon={<GitCompareArrows />}
          title={COMPARISON_MESSAGES.notEnoughPeriods}
          description="İkinci dönemin sonuçları yayımlandığında dönemlerinizi burada karşılaştırabilirsiniz."
        />
      ) : (
        <>
          <PeriodSelectionForm data={data} />
          {data.samePeriodChosen && (
            <StatusMessage variant="info">
              {COMPARISON_MESSAGES.samePeriod}
            </StatusMessage>
          )}
          {data.comparison && <PeriodComparisonResult comparison={data.comparison} />}
        </>
      )}
    </section>
  );
}

function PeriodSelectionForm({ data }: { data: MyComparisonPageData }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Dönem seçin</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          method="get"
          action={COMPARISON_PATH}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <PeriodSelect
            id="comparison-first"
            name={FIRST_PERIOD_PARAM}
            label="1. dönem"
            value={data.firstId}
            periods={data.periods}
          />
          <PeriodSelect
            id="comparison-second"
            name={SECOND_PERIOD_PARAM}
            label="2. dönem"
            value={data.secondId}
            periods={data.periods}
          />
          <Button type="submit">Karşılaştır</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function PeriodSelect({
  id,
  name,
  label,
  value,
  periods,
}: {
  id: string;
  name: string;
  label: string;
  value: string | null;
  periods: MyComparisonPageData["periods"];
}) {
  return (
    <Field className="sm:flex-1">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {/* key: a new selection from the server resets the uncontrolled select. */}
      <select
        key={value ?? ""}
        id={id}
        name={name}
        defaultValue={value ?? ""}
        required
        className={selectClassName}
      >
        <option value="" disabled>
          Seçin
        </option>
        {periods.map((period) => (
          <option key={period.id} value={period.id}>
            {period.title}
          </option>
        ))}
      </select>
    </Field>
  );
}

/**
 * The comparison of two periods: chart and table of the overall and type
 * scores, then the competency table (US 7.1.1 AC2, AC3). Takes an already
 * built comparison, so the mentor screen can show it in mentor mode
 * (T7.3.1-01, T7.3.1-03): masking is done in compareMyPeriods.
 */
export function PeriodComparisonResult({ comparison }: { comparison: MyPeriodComparison }) {
  if (
    comparison.rows.length === 0 &&
    comparison.overall === null &&
    comparison.types.length === 0
  ) {
    return (
      <EmptyState
        icon={<GitCompareArrows />}
        title="Karşılaştırılacak sonuç bulunamadı"
        description="Seçilen dönemlerde yetkinlik puanı yok."
      />
    );
  }

  const scoreRows = summaryRows(comparison);

  return (
    <section className="flex flex-col gap-6" aria-labelledby="comparison-table-heading">
      <div className="flex flex-col gap-2">
        <h2 id="comparison-table-heading">
          {comparison.first.title} → {comparison.second.title}
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Fark = 2. dönem − 1. dönem. Fark 0&apos;dan büyükse artış, küçükse azalış, 0 ise
          değişmedi olarak gösterilir. Eksik ya da gizli puan için fark hesaplanmaz.
        </p>
      </div>

      {scoreRows.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="comparison-scores-heading">
          <h3 id="comparison-scores-heading">Genel ve değerlendirme türü puanları</h3>
          <MyProgressChart
            periodTitles={[comparison.first.title, comparison.second.title]}
            rows={scoreRows.map(toChartRow)}
            ariaLabel="Dönemlere göre genel ve değerlendirme türü puanları grafiği; ayrıntılar aşağıdaki tabloda"
          />
          <Table>
            <TableCaption className="sr-only">
              {comparison.first.title} ile {comparison.second.title} dönemlerinin genel ve
              değerlendirme türü puanları
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Puan</TableHead>
                <TableHead scope="col">1. dönem</TableHead>
                <TableHead scope="col">2. dönem</TableHead>
                <TableHead scope="col">Fark</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {scoreRows.map((row) => (
                <TableRow key={row.key}>
                  <TableHead scope="row">{row.label}</TableHead>
                  <TableCell>{formatOptionalScore(row.cell.first)}</TableCell>
                  <TableCell>{formatOptionalScore(row.cell.second)}</TableCell>
                  <TableCell>
                    <DifferenceCell cell={row.cell} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      {comparison.rows.length > 0 && (
        <CompetencyTable comparison={comparison} />
      )}
    </section>
  );
}

type SummaryRow = { key: string; label: string; cell: MyOverallComparison };

/** Overall score first, then the evaluation types in their display order. */
function summaryRows(comparison: MyPeriodComparison): SummaryRow[] {
  const rows: SummaryRow[] = [];
  if (comparison.overall) {
    rows.push({ key: "overall", label: "Genel dönem puanı", cell: comparison.overall });
  }
  for (const type of comparison.types) {
    rows.push({ key: type.type, label: EVALUATION_TYPE_LABELS[type.type] ?? type.type, cell: type });
  }
  return rows;
}

/** The change is written under the row name in the chart too (AC3): "+0,4 Artış". */
function toChartRow(row: SummaryRow): ProgressChartRow {
  return {
    name: row.label,
    note: describeChange(row.cell),
    cells: [
      { status: row.cell.firstStatus, score: row.cell.first },
      { status: row.cell.secondStatus, score: row.cell.second },
    ],
  };
}

function CompetencyTable({ comparison }: { comparison: MyPeriodComparison }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="comparison-competency-heading">
      <h3 id="comparison-competency-heading">Yetkinlik puanları</h3>
      <Table>
        <TableCaption className="sr-only">
          {comparison.first.title} ile {comparison.second.title} dönemlerinin yetkinlik puanları
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Yetkinlik</TableHead>
            <TableHead scope="col">İlişki</TableHead>
            <TableHead scope="col">1. dönem</TableHead>
            <TableHead scope="col">2. dönem</TableHead>
            <TableHead scope="col">Fark</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {comparison.rows.flatMap((row) =>
            row.cells.map((cell, index) => (
              <TableRow key={`${row.competencyId}-${cell.relation}`}>
                {index === 0 ? (
                  <TableHead scope="rowgroup" rowSpan={row.cells.length} className="align-top">
                    {row.competencyName}
                  </TableHead>
                ) : null}
                {/* Under the rowSpan cell this is the row's first cell but not the first column. */}
                <TableCell className="max-sm:first:static">{RELATION_LABELS[cell.relation]}</TableCell>
                <TableCell>{formatOptionalScore(cell.first)}</TableCell>
                <TableCell>{formatOptionalScore(cell.second)}</TableCell>
                <TableCell>
                  <DifferenceCell cell={cell} />
                </TableCell>
              </TableRow>
            )),
          )}
        </TableBody>
      </Table>
    </section>
  );
}

function formatOptionalScore(score: number | null): string {
  return score === null ? "—" : formatScore(score);
}

/**
 * Signed difference with its direction in words: "+0,5 Artış", "−0,3 Azalış",
 * "0,0 Değişmedi" (US 7.1.1 AC3, Kararlar 5). Colour and an arrow only support
 * the text (design rules section 7); the arrow is hidden from screen readers.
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
