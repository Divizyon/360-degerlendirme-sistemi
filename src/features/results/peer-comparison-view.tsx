"use client";

import { AlertTriangle, ArrowDownRight, ArrowUpRight, GitCompareArrows, Minus, UsersRound } from "lucide-react";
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
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import {
  formatScoreValue,
  formatSignedDelta,
  formatTurkishDate,
  INCOMPARABLE_LABEL,
} from "./comparison-shared";
import {
  INCOMPARABLE_BELOW_THRESHOLD_LABEL,
  type PeerComparisonData,
  type PeerComparisonRow,
  type PeerPointView,
} from "./peer-comparison";

export function PeerComparisonView({ data }: { data: PeerComparisonData }) {
  const router = useRouter();
  const {
    canSelectParticipant,
    participants,
    selectedParticipant,
    availablePeriods,
    firstPeriod,
    secondPeriod,
    warnings,
    rows,
  } = data;

  function navigate(next: {
    participantId?: string;
    firstPeriodId?: string;
    secondPeriodId?: string;
  }) {
    const params = new URLSearchParams();
    const pid = next.participantId ?? selectedParticipant.id;
    const d1 = next.firstPeriodId ?? firstPeriod?.id ?? "";
    const d2 = next.secondPeriodId ?? secondPeriod?.id ?? "";
    if (canSelectParticipant && pid) params.set("katilimci", pid);
    if (d1) params.set("donem1", d1);
    if (d2) params.set("donem2", d2);
    const query = params.toString();
    router.push(query ? `/karsilastirma/akran?${query}` : "/karsilastirma/akran");
  }

  return (
    <section className="space-y-6" aria-labelledby="peer-comparison-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="peer-comparison-heading" className="text-2xl font-semibold">
            Akran Değerlendirmeleri Karşılaştırması
          </h1>
          <p className="text-sm text-muted-foreground">
            {selectedParticipant.name} için seçilen iki dönemin akran sonuçları (aktarılan Google Forms dönemleri dahil).
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {canSelectParticipant && participants.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="peer-participant-select"
                className="block text-sm font-medium"
              >
                Katılımcı
              </label>
              <select
                id="peer-participant-select"
                value={selectedParticipant.id}
                onChange={(e) => navigate({ participantId: e.target.value })}
                className="h-9 min-w-44 rounded-[var(--radius-field)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-default)]"
              >
                {participants.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {availablePeriods.length > 0 && (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="peer-first-period"
                  className="block text-sm font-medium"
                >
                  Önceki dönem
                </label>
                <select
                  id="peer-first-period"
                  value={firstPeriod?.id ?? ""}
                  onChange={(e) => navigate({ firstPeriodId: e.target.value })}
                  className="h-9 min-w-48 rounded-[var(--radius-field)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-default)]"
                >
                  {availablePeriods.map((period) => (
                    <option key={period.id} value={period.id}>
                      {period.title} · {period.sourceLabel} (
                      {formatTurkishDate(period.dateIso)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="peer-second-period"
                  className="block text-sm font-medium"
                >
                  Güncel dönem
                </label>
                <select
                  id="peer-second-period"
                  value={secondPeriod?.id ?? ""}
                  onChange={(e) => navigate({ secondPeriodId: e.target.value })}
                  className="h-9 min-w-48 rounded-[var(--radius-field)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-default)]"
                >
                  {availablePeriods.map((period) => (
                    <option key={period.id} value={period.id}>
                      {period.title} · {period.sourceLabel} (
                      {formatTurkishDate(period.dateIso)})
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>
      </div>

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
          title="Akran sonucu bulunamadı"
          description="Seçilen dönemlerde bu katılımcıya ait akran yetkinlik sonucu yer almıyor."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>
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
                    {firstPeriod.title} (1–5)
                  </TableHead>
                  <TableHead scope="col" numeric>
                    {secondPeriod.title} (1–5)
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
  if (!point) return <span className="text-muted-foreground">—</span>;
  if (point.hidden) {
    return (
      <Badge variant="neutral">{SYSTEM_MESSAGES.insufficientResponses}</Badge>
    );
  }
  if (point.score === null) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <div className="flex flex-col items-end">
      <span className="font-semibold tabular-nums">
        {formatScoreValue(point.score)}
      </span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {point.raterCount} değerlendirici
        {point.belowThresholdForParticipant ? " (eşik altı)" : ""}
      </span>
    </div>
  );
}

function PeerDeltaCell({ row }: { row: PeerComparisonRow }) {
  if (row.incomparableReason === "hidden") {
    return (
      <Badge variant="neutral">{SYSTEM_MESSAGES.insufficientResponses}</Badge>
    );
  }
  if (row.incomparableReason === "below_threshold") {
    return (
      <Badge variant="neutral">{INCOMPARABLE_BELOW_THRESHOLD_LABEL}</Badge>
    );
  }
  if (!row.comparable || row.delta === null) {
    return <Badge variant="neutral">{INCOMPARABLE_LABEL}</Badge>;
  }

  return (
    <span className="inline-flex items-center justify-end gap-1 font-semibold tabular-nums">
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
      {formatSignedDelta(row.delta)}
    </span>
  );
}

function RowNotes({ row }: { row: PeerComparisonRow }) {
  const badges: string[] = [];
  if (row.belowThreshold) badges.push("Eşik altı");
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
