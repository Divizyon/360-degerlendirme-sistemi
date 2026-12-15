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
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { formatScore } from "./calculate-results";
import {
  formatDifference,
  type MyComparisonCell,
  type MyPeriodComparison,
} from "./compare-my-periods";
import { RELATION_LABELS } from "./load-results";
import type { MyComparisonPageData } from "./my-comparison-data";

export const COMPARISON_PATH = "/sonuclarim/karsilastir";
export const FIRST_PERIOD_PARAM = "ilk";
export const SECOND_PERIOD_PARAM = "ikinci";

export const COMPARISON_MESSAGES = {
  notEnoughPeriods: "Karşılaştırma için en az iki yayımlanmış dönem gerekir.",
  samePeriod: "Karşılaştırmak için iki farklı dönem seçin.",
} as const;

// Same look as <Input> (design rules section 5). Kept here instead of
// importing another epic's select style (ADR-0013).
export const selectClassName = [
  "h-[var(--button-height)] w-full min-w-0 rounded-[var(--radius-field)] border-0 bg-[var(--bg-card)] px-3.5 py-2 text-base text-[var(--text-primary)] transition-colors outline-none",
  "focus-visible:ring-2 focus-visible:ring-[var(--accent-default)]",
  "aria-invalid:ring-2 aria-invalid:ring-[var(--status-error-fg)]",
  "disabled:cursor-not-allowed disabled:opacity-45",
].join(" ");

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
        <h1 id="comparison-heading" className="text-2xl font-semibold">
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
            <p role="status" className="text-sm text-[var(--text-secondary)]">
              {COMPARISON_MESSAGES.samePeriod}
            </p>
          )}
          {data.comparison && <ComparisonTable comparison={data.comparison} />}
        </>
      )}
    </section>
  );
}

function PeriodSelectionForm({ data }: { data: MyComparisonPageData }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Dönem seçin</CardTitle>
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

function ComparisonTable({ comparison }: { comparison: MyPeriodComparison }) {
  if (comparison.rows.length === 0 && comparison.overall === null) {
    return (
      <EmptyState
        icon={<GitCompareArrows />}
        title="Karşılaştırılacak sonuç bulunamadı"
        description="Seçilen dönemlerde yetkinlik puanı yok."
      />
    );
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="comparison-table-heading">
      <h2 id="comparison-table-heading" className="text-lg font-semibold">
        {comparison.first.title} → {comparison.second.title}
      </h2>
      <p className="text-sm text-[var(--text-secondary)]">
        Fark = 2. dönem − 1. dönem. Artış + ve yukarı okla, azalış − ve aşağı okla gösterilir.
      </p>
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
          {comparison.overall && (
            <TableRow>
              <TableHead scope="row" colSpan={2}>
                Genel dönem puanı
              </TableHead>
              <TableCell>{formatOptionalScore(comparison.overall.first)}</TableCell>
              <TableCell>{formatOptionalScore(comparison.overall.second)}</TableCell>
              <TableCell>
                <DifferenceCell cell={comparison.overall} />
              </TableCell>
            </TableRow>
          )}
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
 * Signed difference (+0,5 / −0,3). Colour and an arrow only support the sign
 * in the text (design rules section 7); the arrow is hidden from screen readers.
 */
export function DifferenceCell({ cell }: { cell: Pick<MyComparisonCell, "difference" | "reason"> }) {
  if (cell.difference === null) return <>{cell.reason ?? "—"}</>;

  const text = formatDifference(cell.difference);
  if (cell.difference > 0) {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-success-fg)] tabular-nums">
        <ArrowUp className="size-4 shrink-0" aria-hidden="true" />
        {text}
      </span>
    );
  }
  if (cell.difference < 0) {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-error-fg)] tabular-nums">
        <ArrowDown className="size-4 shrink-0" aria-hidden="true" />
        {text}
      </span>
    );
  }
  return <span className="tabular-nums">{text}</span>;
}
