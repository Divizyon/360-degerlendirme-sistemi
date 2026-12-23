"use client";

import { ArrowDown, ArrowUp, GitCompareArrows, Minus, TrendingUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BackLink } from "@/components/ui-kit/back-link";
import { LinkButton } from "@/components/ui-kit/link-button";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";

import type {
  BaselineComparisonData,
  BaselineComparisonTrackRow,
} from "./baseline-comparison";
import {
  BASELINE_COMPARISON_PATH,
  formatScoreValue,
  formatSignedDelta,
  formatTurkishDate,
  GROWTH_COMPARISON_PATH,
  INCOMPARABLE_LABEL,
  PROGRESS_LABEL,
} from "./comparison-shared";
import { HEAT_CHIP_CLASS, heatStyle } from "@/components/ui-kit/heat-cell";

export function BaselineComparisonView({
  data,
}: {
  data: BaselineComparisonData;
}) {
  const {
    canSelectParticipant,
    participants,
    selectedParticipant,
    baselinePeriod,
    availableCurrentPeriods,
    selectedCurrentPeriod,
    selfRows,
    otherRows,
    hasOtherResults,
  } = data;

  /** Address with the given person and period. */
  function hrefFor(nextParticipantId: string, nextPeriodId: string) {
    const params = new URLSearchParams();
    if (canSelectParticipant && nextParticipantId) {
      params.set("katilimci", nextParticipantId);
    }
    if (nextPeriodId) {
      params.set("donem", nextPeriodId);
    }
    const query = params.toString();
    return query ? `${BASELINE_COMPARISON_PATH}?${query}` : BASELINE_COMPARISON_PATH;
  }

  return (
    <section
      className="space-y-6"
      aria-labelledby="baseline-comparison-heading"
    >
      <BackLink href={GROWTH_COMPARISON_PATH}>Gelişim karşılaştırması</BackLink>
      <PageHeader
        title="Başlangıç ve güncel sonuç karşılaştırması"
        titleId="baseline-comparison-heading"
        actions={
          <>
            {canSelectParticipant && participants.length > 0 && (
              <PeriodSelect
                label="Katılımcı"
                selectedId={selectedParticipant.id}
                options={participants.map((person) => ({
                  id: person.id,
                  label: person.name,
                  // Another person: their own latest period with a result.
                  href: hrefFor(person.id, ""),
                }))}
              />
            )}
            {availableCurrentPeriods.length > 0 && (
              <PeriodSelect
                label="Güncel dönem"
                selectedId={selectedCurrentPeriod?.id ?? null}
                options={availableCurrentPeriods.map((period) => ({
                  id: period.id,
                  label: period.title,
                  description: formatTurkishDate(period.dateIso),
                  href: hrefFor(selectedParticipant.id, period.id),
                }))}
              />
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="h2">Başlangıç kaynağı</CardTitle>
            <CardDescription>
              {baselinePeriod
                ? `${baselinePeriod.title} · ${baselinePeriod.sourceLabel}`
                : "Başlangıç envanteri henüz aktarılmadı"}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground tabular-nums">
            Tarih: {formatTurkishDate(baselinePeriod?.dateIso ?? null)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="h2">Güncel kaynak</CardTitle>
            <CardDescription>
              {selectedCurrentPeriod
                ? `${selectedCurrentPeriod.title} · ${selectedCurrentPeriod.sourceLabel}`
                : "Yayımlanmış güncel dönem bulunmuyor"}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground tabular-nums">
            Tarih: {formatTurkishDate(selectedCurrentPeriod?.dateIso ?? null)}
          </CardContent>
        </Card>
      </div>

      {selfRows.length === 0 && otherRows.length === 0 ? (
        <EmptyState
          icon={<GitCompareArrows />}
          title="Bu kişinin seçili dönemlerde sonucu yok"
          description={
            hasOtherResults
              ? `${selectedParticipant.name} için başka bir dönemde sonuç var.`
              : "Yukarıdan başka bir katılımcı ya da dönem seç."
          }
          action={
            hasOtherResults ? (
              <LinkButton href={hrefFor(selectedParticipant.id, "")}>Sonucu olan dönemi göster</LinkButton>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          <ComparisonTrackCard
            title="Öz değerlendirme farkları"
            description="Katılımcının kendi başlangıç ve güncel öz değerlendirmeleri arasındaki fark."
            rows={selfRows}
          />
          <ComparisonTrackCard
            title="Diğer kaynaklardan gelen farklar"
            description="Akran, mentor ve program ekibi değerlendirmelerinden gelen başlangıç ve güncel farklar."
            rows={otherRows}
          />
        </div>
      )}
    </section>
  );
}

function ComparisonTrackCard({
  title,
  description,
  rows,
}: {
  title: string;
  description: string;
  rows: readonly BaselineComparisonTrackRow[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Bu kaynak için yetkinlik sonucu bulunmuyor.
          </p>
        ) : (
          <Table>
            <TableCaption className="sr-only">{title}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Yetkinlik</TableHead>
                <TableHead scope="col" numeric>
                  Başlangıç (1–5)
                </TableHead>
                <TableHead scope="col" numeric>
                  Güncel (1–5)
                </TableHead>
                <TableHead scope="col" numeric>
                  Fark
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={`${row.track}-${row.competencyId}`}>
                  <TableCell className="font-medium">
                    {row.competencyName}
                  </TableCell>
                  <TableCell numeric>
                    <PointCell point={row.baseline} />
                  </TableCell>
                  <TableCell numeric>
                    <PointCell point={row.current} />
                  </TableCell>
                  <TableCell numeric>
                    <DeltaCell row={row} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function PointCell({
  point,
}: {
  point: BaselineComparisonTrackRow["baseline"];
}) {
  if (!point || point.score === null) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <div className="flex flex-col items-end">
      <span className={HEAT_CHIP_CLASS} style={heatStyle(point.score)}>
        {formatScoreValue(point.score)}
      </span>
      <span className="text-xs text-muted-foreground">
        {point.sourceLabel} · {formatTurkishDate(point.dateIso)}
      </span>
    </div>
  );
}

function DeltaCell({ row }: { row: BaselineComparisonTrackRow }) {
  if (!row.comparable || row.delta === null) {
    return <Badge variant="neutral">{INCOMPARABLE_LABEL}</Badge>;
  }

  const label = formatSignedDelta(row.delta);
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
        {row.delta > 0 ? (
          <ArrowUp
            className="size-4 text-[var(--status-success-fg)]"
            aria-hidden="true"
          />
        ) : row.delta < 0 ? (
          <ArrowDown
            className="size-4 text-[var(--status-error-fg)]"
            aria-hidden="true"
          />
        ) : (
          <Minus
            className="size-4 text-[var(--text-secondary)]"
            aria-hidden="true"
          />
        )}
        {label}
      </span>
      {row.isProgress && (
        <Badge variant="success">
          <TrendingUp className="size-3" aria-hidden="true" />
          {PROGRESS_LABEL}
        </Badge>
      )}
    </div>
  );
}
