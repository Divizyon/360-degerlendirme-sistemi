"use client";

import { ArrowDownRight, ArrowUpRight, GitCompareArrows, Minus, TrendingUp } from "lucide-react";
import { useRouter } from "next/navigation";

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

import type {
  BaselineComparisonData,
  BaselineComparisonTrackRow,
} from "./baseline-comparison";
import {
  formatScoreValue,
  formatSignedDelta,
  formatTurkishDate,
  INCOMPARABLE_LABEL,
  PROGRESS_LABEL,
} from "./comparison-shared";

export function BaselineComparisonView({
  data,
}: {
  data: BaselineComparisonData;
}) {
  const router = useRouter();
  const {
    canSelectParticipant,
    participants,
    selectedParticipant,
    baselinePeriod,
    availableCurrentPeriods,
    selectedCurrentPeriod,
    selfRows,
    otherRows,
  } = data;

  function navigate(nextParticipantId: string, nextPeriodId: string) {
    const params = new URLSearchParams();
    if (canSelectParticipant && nextParticipantId) {
      params.set("katilimci", nextParticipantId);
    }
    if (nextPeriodId) {
      params.set("donem", nextPeriodId);
    }
    const query = params.toString();
    router.push(
      query ? `/karsilastirma/baslangic?${query}` : "/karsilastirma/baslangic",
    );
  }

  return (
    <section
      className="space-y-6"
      aria-labelledby="baseline-comparison-heading"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            id="baseline-comparison-heading"
            className="text-2xl font-semibold"
          >
            Başlangıç ve Güncel Sonuç Karşılaştırması
          </h1>
          <p className="text-sm text-muted-foreground">
            {selectedParticipant.name} için başlangıç envanteri ile güncel dönem yetkinlik puanları.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {canSelectParticipant && participants.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="baseline-participant-select"
                className="block text-sm font-medium"
              >
                Katılımcı
              </label>
              <select
                id="baseline-participant-select"
                value={selectedParticipant.id}
                onChange={(e) =>
                  navigate(e.target.value, selectedCurrentPeriod?.id ?? "")
                }
                className="h-9 min-w-48 rounded-[var(--radius-field)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-default)]"
              >
                {participants.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {availableCurrentPeriods.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="baseline-period-select"
                className="block text-sm font-medium"
              >
                Güncel dönem
              </label>
              <select
                id="baseline-period-select"
                value={selectedCurrentPeriod?.id ?? ""}
                onChange={(e) =>
                  navigate(selectedParticipant.id, e.target.value)
                }
                className="h-9 min-w-52 rounded-[var(--radius-field)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-default)]"
              >
                {availableCurrentPeriods.map((period) => (
                  <option key={period.id} value={period.id}>
                    {period.title} ({formatTurkishDate(period.dateIso)})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Başlangıç kaynağı</CardTitle>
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
            <CardTitle className="text-base">Güncel kaynak</CardTitle>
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
          title="Karşılaştırılacak sonuç yok"
          description="Seçilen katılımcı için başlangıç veya güncel döneme ait yetkinlik sonucu bulunamadı."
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
            description="Akran, mentor ve program yürütücüsü değerlendirmelerinden gelen başlangıç ve güncel farklar."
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
        <CardTitle>{title}</CardTitle>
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
      <span className="font-semibold tabular-nums">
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
          <ArrowUpRight
            className="size-4 text-[var(--status-success-fg)]"
            aria-hidden="true"
          />
        ) : row.delta < 0 ? (
          <ArrowDownRight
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
