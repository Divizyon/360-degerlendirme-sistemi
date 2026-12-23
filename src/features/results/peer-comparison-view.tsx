"use client";

import { AlertTriangle, ArrowDown, ArrowUp, GitCompareArrows, Minus, UsersRound } from "lucide-react";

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

import {
  formatScoreValue,
  formatSignedDelta,
  formatTurkishDate,
  GROWTH_COMPARISON_PATH,
  INCOMPARABLE_LABEL,
  PEER_COMPARISON_PATH,
} from "./comparison-shared";
import { HEAT_CHIP_CLASS, heatStyle } from "@/components/ui-kit/heat-cell";
import {
  type PeerComparisonData,
  type PeerComparisonRow,
  type PeerPointView,
} from "./peer-comparison";

export function PeerComparisonView({ data }: { data: PeerComparisonData }) {
  const {
    canSelectParticipant,
    participants,
    selectedParticipant,
    availablePeriods,
    firstPeriod,
    secondPeriod,
    warnings,
    rows,
    hasOtherResults,
  } = data;

  /** Address with one choice changed; the other two are kept. */
  function hrefFor(next: {
    participantId?: string;
    firstPeriodId?: string;
    secondPeriodId?: string;
  }) {
    const params = new URLSearchParams();
    const pid = next.participantId ?? selectedParticipant.id;
    // Another person: their own latest periods with a result, not the previous person's.
    const keep = next.participantId === undefined;
    const d1 = next.firstPeriodId ?? (keep ? firstPeriod?.id : undefined) ?? "";
    const d2 = next.secondPeriodId ?? (keep ? secondPeriod?.id : undefined) ?? "";
    if (canSelectParticipant && pid) params.set("katilimci", pid);
    if (d1) params.set("donem1", d1);
    if (d2) params.set("donem2", d2);
    const query = params.toString();
    return query ? `${PEER_COMPARISON_PATH}?${query}` : PEER_COMPARISON_PATH;
  }

  const periodOptions = (hrefOf: (periodId: string) => string) =>
    availablePeriods.map((period) => ({
      id: period.id,
      label: period.title,
      description: `${period.sourceLabel} · ${formatTurkishDate(period.dateIso)}`,
      href: hrefOf(period.id),
    }));

  return (
    <section className="space-y-6" aria-labelledby="peer-comparison-heading">
      <BackLink href={GROWTH_COMPARISON_PATH}>Gelişim karşılaştırması</BackLink>
      <PageHeader
        title="Akran değerlendirmeleri karşılaştırması"
        titleId="peer-comparison-heading"
        actions={
          <>
            {canSelectParticipant && participants.length > 0 && (
              <PeriodSelect
                label="Katılımcı"
                selectedId={selectedParticipant.id}
                options={participants.map((person) => ({
                  id: person.id,
                  label: person.name,
                  href: hrefFor({ participantId: person.id }),
                }))}
              />
            )}
            {availablePeriods.length > 0 && (
              <>
                <PeriodSelect
                  label="Önceki dönem"
                  selectedId={firstPeriod?.id ?? null}
                  options={periodOptions((firstPeriodId) => hrefFor({ firstPeriodId }))}
                />
                <PeriodSelect
                  label="Güncel dönem"
                  selectedId={secondPeriod?.id ?? null}
                  options={periodOptions((secondPeriodId) => hrefFor({ secondPeriodId }))}
                />
              </>
            )}
          </>
        }
      />

      {warnings.length > 0 && (
        <Card role="status">
          <CardContent className="flex items-start gap-3 py-4">
            <AlertTriangle
              className="mt-0.5 size-5 shrink-0 text-[var(--status-warning-fg)]"
              aria-hidden="true"
            />
            <ul className="space-y-1 text-sm text-[var(--status-warning-fg)]">
              {warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {availablePeriods.length < 2 || !firstPeriod || !secondPeriod ? (
        <EmptyState
          icon={<GitCompareArrows />}
          title="Karşılaştırma için en az iki dönem gerekli"
          description="Akran değerlendirmelerini karşılaştırmak için en az iki yayımlanmış veya aktarılmış dönem bulunmalıdır."
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<UsersRound />}
          title="Bu kişinin seçili dönemlerde akran sonucu yok"
          description={
            hasOtherResults
              ? `${selectedParticipant.name} için başka dönemlerde sonuç var.`
              : "Yukarıdan başka bir katılımcı ya da dönem seç."
          }
          action={
            hasOtherResults ? (
              <LinkButton href={hrefFor({ participantId: selectedParticipant.id })}>Sonucu olan dönemleri göster</LinkButton>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle as="h2">
              {firstPeriod.title} → {secondPeriod.title}
            </CardTitle>
            <CardDescription>
              {firstPeriod.sourceLabel} ({formatTurkishDate(firstPeriod.dateIso)}) ile{" "}
              {secondPeriod.sourceLabel} ({formatTurkishDate(secondPeriod.dateIso)}) akran karşılaştırması.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableCaption className="sr-only">
                Önceki ve güncel akran değerlendirme karşılaştırması
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Yetkinlik</TableHead>
                  <TableHead scope="col" numeric>
                    Önceki (1–5)
                  </TableHead>
                  <TableHead scope="col" numeric>
                    Güncel (1–5)
                  </TableHead>
                  <TableHead scope="col" numeric>
                    Fark
                  </TableHead>
                  <TableHead scope="col">Not</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.competencyId}>
                    <TableCell className="font-medium">
                      {row.competencyName}
                    </TableCell>
                    <TableCell numeric>
                      <PeerScoreCell point={row.first} />
                    </TableCell>
                    <TableCell numeric>
                      <PeerScoreCell point={row.second} />
                    </TableCell>
                    <TableCell numeric>
                      <PeerDeltaCell row={row} />
                    </TableCell>
                    <TableCell>
                      <RowNotes row={row} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}

function PeerScoreCell({ point }: { point: PeerPointView | null }) {
  if (!point || point.score === null) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <div className="flex flex-col items-end">
      <span className={HEAT_CHIP_CLASS} style={heatStyle(point.score)}>
        {formatScoreValue(point.score)}
      </span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {point.raterCount} değerlendirici
      </span>
    </div>
  );
}

function PeerDeltaCell({ row }: { row: PeerComparisonRow }) {
  if (!row.comparable || row.delta === null) {
    return <Badge variant="neutral">{INCOMPARABLE_LABEL}</Badge>;
  }

  return (
    <span className="inline-flex items-center justify-end gap-1 font-semibold tabular-nums">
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
      {formatSignedDelta(row.delta)}
    </span>
  );
}

function RowNotes({ row }: { row: PeerComparisonRow }) {
  const badges: string[] = [];
  if (row.raterCountDiffers) badges.push("Değerlendirici sayısı farklı");
  if (row.questionSetDiffers) badges.push("Soru seti farklı");
  if (badges.length === 0) return <span className="text-muted-foreground">—</span>;

  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((text) => (
        <Badge key={text} variant="warning">
          {text}
        </Badge>
      ))}
    </div>
  );
}
